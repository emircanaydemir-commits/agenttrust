// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Ownable2Step } from "@openzeppelin/contracts/access/Ownable2Step.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import { ITradeVault } from "./interfaces/ITradeVault.sol";
import { SwapRouter02Adapter } from "./adapters/SwapRouter02Adapter.sol";
import { PriceMath } from "./libraries/PriceMath.sol";

/// @title TradeVault
/// @notice Enforces user-signed price, slippage, deadline, and replay limits on-chain before swapping USDC -> WETH.
contract TradeVault is ITradeVault, SwapRouter02Adapter, Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Demo per-trade spend cap: 1,000 USDC (6 decimals).
    uint256 public constant MAX_AMOUNT_IN = 1_000 * 1e6;

    /// @notice Maximum allowed slippage: 500 BPS (5%).
    uint16 public constant MAX_SLIPPAGE_BPS = 500;

    mapping(address user => mapping(bytes32 requestId => bool)) private _executed;

    /// @notice Per-user autonomous trading policy.
    mapping(address user => AgentPolicy) public policies;

    /// @notice USDC (6 decimals) spent autonomously by user on `spentDay[user]`.
    mapping(address user => uint256) public spentToday;

    /// @notice UTC day index (`block.timestamp / 1 days`) corresponding to `spentToday[user]`.
    mapping(address user => uint256) public spentDay;

    constructor(address usdc_, address weth_, uint24 poolFee_, address router_, address initialOwner)
        SwapRouter02Adapter(usdc_, weth_, poolFee_, router_)
        Ownable(initialOwner)
    { }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @inheritdoc ITradeVault
    function executeBuy(BuyParams calldata p) external override returns (uint256 amountOut) {
        return _execute(msg.sender, p, false);
    }

    /// @inheritdoc ITradeVault
    function setAgentPolicy(AgentPolicy calldata policy) external override {
        if (policy.agent == address(0)) revert NotAuthorizedAgent();
        if (policy.validUntil <= block.timestamp) revert PolicyExpired();
        if (
            policy.maxAmountPerTrade == 0 || policy.maxAmountPerTrade > MAX_AMOUNT_IN
                || policy.dailyLimit < policy.maxAmountPerTrade
        ) {
            revert InvalidAmount();
        }
        if (policy.maxUsdcPerEthX6 == 0) revert InvalidPrice();
        if (policy.maxSlippageBps > MAX_SLIPPAGE_BPS) revert SlippageTooHigh();

        policies[msg.sender] = policy;
        emit AgentPolicySet(msg.sender, policy.agent, policy.validUntil);
    }

    /// @inheritdoc ITradeVault
    function revokeAgent() external override {
        delete policies[msg.sender];
        emit AgentRevoked(msg.sender);
    }

    /// @inheritdoc ITradeVault
    function executeBuyFor(address user, BuyParams calldata p) external override returns (uint256 amountOut) {
        AgentPolicy memory policy = policies[user];
        if (policy.agent == address(0) || msg.sender != policy.agent) revert NotAuthorizedAgent();
        if (block.timestamp > policy.validUntil) revert PolicyExpired();
        if (p.amountIn > policy.maxAmountPerTrade) revert PolicyLimitExceeded();
        if (p.maxUsdcPerEthX6 > policy.maxUsdcPerEthX6) revert PolicyLimitExceeded();
        if (p.maxSlippageBps > policy.maxSlippageBps) revert PolicyLimitExceeded();

        uint256 currentDay = block.timestamp / 1 days;
        uint256 currentSpent = spentDay[user] == currentDay ? spentToday[user] : 0;
        if (currentSpent + p.amountIn > policy.dailyLimit) revert PolicyLimitExceeded();

        spentDay[user] = currentDay;
        spentToday[user] = currentSpent + p.amountIn;

        return _execute(user, p, true);
    }

    /// @inheritdoc ITradeVault
    function previewMinOut(BuyParams calldata p)
        external
        pure
        override
        returns (uint256 priceFloor, uint256 userApproved, uint256 effective)
    {
        return _computeMinOuts(p);
    }

    /// @inheritdoc ITradeVault
    function executed(address user, bytes32 requestId) external view override returns (bool) {
        return _executed[user][requestId];
    }

    function _computeMinOuts(BuyParams calldata p)
        internal
        pure
        returns (uint256 priceFloor, uint256 userApproved, uint256 effective)
    {
        if (p.maxUsdcPerEthX6 == 0 || p.quoteOut == 0) revert InvalidPrice();
        if (p.maxSlippageBps > MAX_SLIPPAGE_BPS) revert SlippageTooHigh();

        priceFloor = PriceMath.priceFloorMinOut(p.amountIn, p.maxUsdcPerEthX6);
        userApproved = PriceMath.userApprovedMinOut(p.quoteOut, p.maxSlippageBps);
        effective = PriceMath.effectiveMinOut(priceFloor, userApproved);
    }

    function _execute(address user, BuyParams calldata p, bool autonomous)
        internal
        nonReentrant
        whenNotPaused
        returns (uint256 received)
    {
        if (block.timestamp > p.deadline) revert DeadlineExpired();
        if (p.amountIn == 0 || p.amountIn > MAX_AMOUNT_IN) revert InvalidAmount();

        (,, uint256 effective) = _computeMinOuts(p);

        if (_executed[user][p.requestId]) revert RequestAlreadyExecuted();
        _executed[user][p.requestId] = true;

        uint256 wethBefore = WETH.balanceOf(user);

        USDC.safeTransferFrom(user, address(this), p.amountIn);
        USDC.forceApprove(address(ROUTER), p.amountIn);
        _swapExactInput(p.amountIn, effective, user);
        USDC.forceApprove(address(ROUTER), 0);

        received = WETH.balanceOf(user) - wethBefore;
        if (received < effective) revert InsufficientOutput(received, effective);

        emit SwapExecuted(user, p.requestId, p.amountIn, received, effective, autonomous);
    }
}

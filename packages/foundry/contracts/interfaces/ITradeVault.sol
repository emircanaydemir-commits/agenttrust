// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ITradeVault
/// @notice Locked interface for the AgentTrust TradeVault contract.
interface ITradeVault {
    struct BuyParams {
        bytes32 requestId;
        uint256 amountIn;
        uint256 maxUsdcPerEthX6;
        uint256 quoteOut;
        uint16 maxSlippageBps;
        uint256 deadline;
    }

    struct AgentPolicy {
        address agent;
        uint256 maxAmountPerTrade;
        uint256 dailyLimit;
        uint256 maxUsdcPerEthX6;
        uint16 maxSlippageBps;
        uint64 validUntil;
    }

    event SwapExecuted(
        address indexed user,
        bytes32 indexed requestId,
        uint256 amountIn,
        uint256 amountOut,
        uint256 effectiveMinOut,
        bool autonomous
    );
    event AgentPolicySet(address indexed user, address indexed agent, uint64 validUntil);
    event AgentRevoked(address indexed user);

    error DeadlineExpired();
    error InvalidAmount();
    error InvalidPrice();
    error SlippageTooHigh();
    error RequestAlreadyExecuted();
    error InsufficientOutput(uint256 received, uint256 required);
    error NotAuthorizedAgent();
    error PolicyExpired();
    error PolicyLimitExceeded();

    function executeBuy(BuyParams calldata p) external returns (uint256 amountOut);

    function setAgentPolicy(AgentPolicy calldata policy) external;
    function revokeAgent() external;
    function executeBuyFor(address user, BuyParams calldata p) external returns (uint256 amountOut);

    function previewMinOut(BuyParams calldata p)
        external
        pure
        returns (uint256 priceFloor, uint256 userApproved, uint256 effective);

    function executed(address user, bytes32 requestId) external view returns (bool);
}

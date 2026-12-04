// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { ScaffoldETHDeploy } from "./DeployHelpers.s.sol";
import { TradeVault } from "../contracts/TradeVault.sol";

/// @notice Deploys TradeVault on Ethereum Sepolia against the real Uniswap v3 route
///         (USDC -> WETH, fee 500, SwapRouter02). Addresses match lib/uniswap/config.ts and
///         docs/UNISWAP_NOTES.md (official Uniswap deployments + Circle docs, checked on-chain).
/// @dev Sign with a browser wallet, no private key on disk:
///      forge script script/DeployTradeVault.s.sol --rpc-url <sepolia rpc> --browser --sender <wallet> --broadcast
contract DeployTradeVault is ScaffoldETHDeploy {
    uint256 internal constant SEPOLIA_CHAIN_ID = 11_155_111;

    address internal constant SEPOLIA_USDC = 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238;
    address internal constant SEPOLIA_WETH = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14;
    address internal constant SEPOLIA_SWAP_ROUTER_02 = 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;
    uint24 internal constant POOL_FEE = 500;

    error WrongChain(uint256 chainId);
    error MissingCode(address target);

    function run() external ScaffoldEthDeployerRunner {
        if (block.chainid != SEPOLIA_CHAIN_ID) revert WrongChain(block.chainid);
        _requireCode(SEPOLIA_USDC);
        _requireCode(SEPOLIA_WETH);
        _requireCode(SEPOLIA_SWAP_ROUTER_02);

        TradeVault vault = new TradeVault(SEPOLIA_USDC, SEPOLIA_WETH, POOL_FEE, SEPOLIA_SWAP_ROUTER_02, deployer);

        deployments.push(Deployment({ name: "TradeVault", addr: address(vault) }));
    }

    function _requireCode(address target) internal view {
        if (target.code.length == 0) revert MissingCode(target);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { ScaffoldETHDeploy } from "./DeployHelpers.s.sol";
import { MockUSDC, MockWETH } from "../contracts/mocks/MockERC20.sol";
import { MockSwapRouter } from "../contracts/mocks/MockSwapRouter.sol";
import { TradeVault } from "../contracts/TradeVault.sol";

/// @notice Deploys MockUSDC, MockWETH, MockSwapRouter, and TradeVault for local Anvil development.
contract DeployLocal is ScaffoldETHDeploy {
    uint24 public constant LOCAL_POOL_FEE = 3000;
    uint256 public constant INITIAL_MOCK_USDC = 10_000 * 1e6;
    uint256 public constant INITIAL_ROUTER_WETH = 100 ether;
    address public constant ANVIL_DEFAULT_USER = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;

    function run() external ScaffoldEthDeployerRunner {
        MockUSDC usdc = new MockUSDC();
        MockWETH weth = new MockWETH();
        MockSwapRouter router = new MockSwapRouter();
        TradeVault vault = new TradeVault(address(usdc), address(weth), LOCAL_POOL_FEE, address(router), deployer);

        usdc.mint(deployer, INITIAL_MOCK_USDC);
        if (ANVIL_DEFAULT_USER != deployer) {
            usdc.mint(ANVIL_DEFAULT_USER, INITIAL_MOCK_USDC);
        }

        address demoWallet = vm.envOr("DEMO_WALLET", address(0));
        if (demoWallet != address(0) && demoWallet != deployer && demoWallet != ANVIL_DEFAULT_USER) {
            usdc.mint(demoWallet, INITIAL_MOCK_USDC);
        }

        weth.mint(address(router), INITIAL_ROUTER_WETH);

        deployments.push(Deployment({ name: "MockUSDC", addr: address(usdc) }));
        deployments.push(Deployment({ name: "MockWETH", addr: address(weth) }));
        deployments.push(Deployment({ name: "MockSwapRouter", addr: address(router) }));
        deployments.push(Deployment({ name: "TradeVault", addr: address(vault) }));
    }
}

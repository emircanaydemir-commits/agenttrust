// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockERC20
/// @notice Mintable ERC-20 mock with configurable decimals for local dev and Foundry tests.
contract MockERC20 is ERC20 {
    uint8 private immutable _decimals;

    constructor(string memory name_, string memory symbol_, uint8 decimals_) ERC20(name_, symbol_) {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @notice Named MockUSDC wrapper so Scaffold-ETH ABI generation preserves distinct MockUSDC/MockWETH keys.
contract MockUSDC is MockERC20 {
    constructor() MockERC20("Mock USD Coin", "MockUSDC", 6) { }
}

/// @notice Named MockWETH wrapper so Scaffold-ETH ABI generation preserves distinct MockUSDC/MockWETH keys.
contract MockWETH is MockERC20 {
    constructor() MockERC20("Mock Wrapped Ether", "MockWETH", 18) { }
}

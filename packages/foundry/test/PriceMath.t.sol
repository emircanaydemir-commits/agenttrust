// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { stdJson } from "forge-std/StdJson.sol";
import { PriceMath } from "../contracts/libraries/PriceMath.sol";

/// @notice External wrapper so vm.expectRevert catches library reverts across call boundaries.
contract PriceMathHarness {
    function ceilDiv(uint256 a, uint256 b) external pure returns (uint256) {
        return PriceMath.ceilDiv(a, b);
    }

    function priceFloorMinOut(uint256 amountIn, uint256 maxUsdcPerEthX6) external pure returns (uint256) {
        return PriceMath.priceFloorMinOut(amountIn, maxUsdcPerEthX6);
    }

    function userApprovedMinOut(uint256 quoteOut, uint16 maxSlippageBps) external pure returns (uint256) {
        return PriceMath.userApprovedMinOut(quoteOut, maxSlippageBps);
    }

    function quotedUsdcPerEthX6(uint256 amountIn, uint256 quoteOut) external pure returns (uint256) {
        return PriceMath.quotedUsdcPerEthX6(amountIn, quoteOut);
    }
}

contract PriceMathTest is Test {
    using stdJson for string;

    string internal constant VECTORS_PATH = "../shared/vectors/price-math.json";
    PriceMathHarness internal harness;

    function setUp() public {
        harness = new PriceMathHarness();
    }

    function test_CeilDivVectors() public view {
        string memory json = vm.readFile(VECTORS_PATH);
        uint256 i = 0;
        while (vm.keyExistsJson(json, string.concat(".ceilDivCases[", vm.toString(i), "]"))) {
            string memory prefix = string.concat(".ceilDivCases[", vm.toString(i), "]");
            string memory name = json.readString(string.concat(prefix, ".name"));
            uint256 a = vm.parseUint(json.readString(string.concat(prefix, ".a")));
            uint256 b = vm.parseUint(json.readString(string.concat(prefix, ".b")));
            uint256 expected = vm.parseUint(json.readString(string.concat(prefix, ".expected")));

            assertEq(PriceMath.ceilDiv(a, b), expected, name);
            unchecked {
                ++i;
            }
        }
        assertGe(i, 6, "expected at least 6 ceilDiv vectors");
    }

    function test_PriceMathSharedVectors() public view {
        string memory json = vm.readFile(VECTORS_PATH);
        uint256 i = 0;
        while (vm.keyExistsJson(json, string.concat(".cases[", vm.toString(i), "]"))) {
            string memory prefix = string.concat(".cases[", vm.toString(i), "]");
            string memory name = json.readString(string.concat(prefix, ".name"));

            uint256 amountIn = vm.parseUint(json.readString(string.concat(prefix, ".amountIn")));
            uint256 maxUsdcPerEthX6 = vm.parseUint(json.readString(string.concat(prefix, ".maxUsdcPerEthX6")));
            uint256 quoteOut = vm.parseUint(json.readString(string.concat(prefix, ".quoteOut")));
            uint16 maxSlippageBps = uint16(vm.parseUint(json.readString(string.concat(prefix, ".maxSlippageBps"))));

            uint256 expectedFloor = vm.parseUint(json.readString(string.concat(prefix, ".priceFloorMinOut")));
            uint256 expectedApproved = vm.parseUint(json.readString(string.concat(prefix, ".userApprovedMinOut")));
            uint256 expectedEffective = vm.parseUint(json.readString(string.concat(prefix, ".effectiveMinOut")));
            uint256 expectedQuotedPrice = vm.parseUint(json.readString(string.concat(prefix, ".quotedUsdcPerEthX6")));

            uint256 actualFloor = PriceMath.priceFloorMinOut(amountIn, maxUsdcPerEthX6);
            uint256 actualApproved = PriceMath.userApprovedMinOut(quoteOut, maxSlippageBps);
            uint256 actualEffective = PriceMath.effectiveMinOut(actualFloor, actualApproved);
            uint256 actualQuotedPrice = PriceMath.quotedUsdcPerEthX6(amountIn, quoteOut);

            assertEq(actualFloor, expectedFloor, string.concat(name, ": priceFloor"));
            assertEq(actualApproved, expectedApproved, string.concat(name, ": userApproved"));
            assertEq(actualEffective, expectedEffective, string.concat(name, ": effective"));
            assertEq(actualQuotedPrice, expectedQuotedPrice, string.concat(name, ": quotedUsdcPerEthX6"));

            unchecked {
                ++i;
            }
        }
        assertGe(i, 10, "expected at least 10 shared vectors");
    }

    function test_RevertWhen_DivisionByZero() public {
        vm.expectRevert(PriceMath.DivisionByZero.selector);
        harness.ceilDiv(100, 0);

        vm.expectRevert(PriceMath.DivisionByZero.selector);
        harness.priceFloorMinOut(100, 0);

        vm.expectRevert(PriceMath.DivisionByZero.selector);
        harness.quotedUsdcPerEthX6(100, 0);
    }

    function test_RevertWhen_SlippageTooHigh() public {
        vm.expectRevert(PriceMath.InvalidSlippageBps.selector);
        harness.userApprovedMinOut(1 ether, 501);
    }
}

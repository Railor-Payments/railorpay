// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
import {Test} from "forge-std/Test.sol";
import {RailorCctpFunding} from "../src/RailorCctpFunding.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @dev Local fork only. No signatures or transaction broadcast.
contract FundingForkTest is Test {
    using SafeERC20 for IERC20;

    function testEthereumSwapAndBurn() public {
        vm.skip(block.chainid != 1 || address(0xdAC17F958D2ee523a2206206994597C13D831ec7).code.length == 0);
        RailorCctpFunding gateway = new RailorCctpFunding();
        IERC20 usdt = gateway.USDT();
        deal(address(usdt), address(this), 350e6);
        usdt.forceApprove(address(gateway), 330e6);
        uint32[3] memory domains = [uint32(26), 6, 5];
        for (uint256 i = 0; i < 3; i++) {
            uint256 prior = gateway.USDC().totalSupply();
            bytes32 order = bytes32(i + 1);
            gateway.fund(
                RailorCctpFunding.Funding(
                    order,
                    domains[i],
                    i == 2 ? bytes32("owner") : bytes32(0),
                    i == 2 ? bytes32("fixtureATA") : bytes32(0),
                    100e6,
                    500000,
                    110e6,
                    block.timestamp + 300
                )
            );
            assertEq(prior - gateway.USDC().totalSupply(), 100500000);
            assertEq(usdt.balanceOf(address(gateway)), 0);
            assertEq(gateway.USDC().balanceOf(address(gateway)), 0);
            assertTrue(gateway.initiated(address(this), order));
        }
    }
}

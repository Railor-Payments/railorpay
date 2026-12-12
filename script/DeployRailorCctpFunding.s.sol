// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
import {Script} from "forge-std/Script.sol";
import {RailorCctpFunding} from "../src/RailorCctpFunding.sol";

contract DeployRailorCctpFunding is Script {
    function run() external returns (RailorCctpFunding funding) {
        require(block.chainid == 1, "Ethereum mainnet only");
        vm.startBroadcast();
        funding = new RailorCctpFunding();
        vm.stopBroadcast();
    }
}

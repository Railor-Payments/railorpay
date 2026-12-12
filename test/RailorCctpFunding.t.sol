// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {RailorCctpFunding, IExactOutputRouter, ITokenMessengerV2} from "../src/RailorCctpFunding.sol";

contract Token is ERC20 {
    constructor() ERC20("Fixture", "FX") {}

    function mint(address to, uint256 qty) external {
        _mint(to, qty);
    }
}

contract Router is IExactOutputRouter {
    bool public underpay;

    function setUnderpay() external {
        underpay = true;
    }

    function exactOutputSingle(ExactOutputSingleParams calldata p) external payable returns (uint256) {
        require(p.fee == 100 && p.amountInMaximum >= p.amountOut, "slippage");
        Token(p.tokenIn).transferFrom(msg.sender, address(this), p.amountOut);
        Token(p.tokenOut).mint(p.recipient, p.amountOut - (underpay ? 1 : 0));
        return p.amountOut;
    }
}

contract Messenger is ITokenMessengerV2 {
    bytes public hook;
    uint32 public domain;
    bytes32 public recipient;
    uint256 public fee;
    bool public paused;

    function pause() external {
        paused = true;
    }

    function depositForBurnWithHook(
        uint256 amount,
        uint32 dest,
        bytes32 to,
        address token,
        bytes32 caller,
        uint256 maxFee,
        uint32 threshold,
        bytes calldata data
    ) external {
        require(!paused, "paused");
        require(caller == 0 && threshold == 1000);
        domain = dest;
        recipient = to;
        hook = data;
        fee = maxFee;
        Token(token).transferFrom(msg.sender, address(this), amount);
    }
}

contract FundingTest is Test {
    RailorCctpFunding gateway;
    Token usdc;
    Token usdt;
    Router router;
    Messenger messenger;
    RailorCctpFunding.Funding f;

    function setUp() public {
        vm.chainId(1);
        gateway = new RailorCctpFunding();
        usdc = Token(address(gateway.USDC()));
        usdt = Token(address(gateway.USDT()));
        router = Router(address(gateway.ROUTER()));
        messenger = Messenger(address(gateway.MESSENGER()));
        vm.etch(address(usdt), type(Token).runtimeCode);
        vm.etch(address(usdc), type(Token).runtimeCode);
        vm.etch(address(router), type(Router).runtimeCode);
        vm.etch(address(messenger), type(Messenger).runtimeCode);
        usdt.mint(address(this), 200e6);
        usdt.approve(address(gateway), type(uint256).max);
        f = RailorCctpFunding.Funding(bytes32("order"), 26, 0, 0, 100e6, 50000, 101e6, block.timestamp + 300);
    }

    function testArc() public {
        gateway.fund(f);
        assertEq(usdt.balanceOf(address(this)), 99950000);
        assertEq(usdc.balanceOf(address(messenger)), 100050000);
        assertEq(usdt.allowance(address(gateway), address(router)), 0);
        assertEq(usdc.allowance(address(gateway), address(messenger)), 0);
        assertEq(usdt.balanceOf(address(gateway)), 0);
        assertEq(usdc.balanceOf(address(gateway)), 0);
        assertEq(messenger.domain(), 26);
        assertEq(messenger.recipient(), bytes32(uint256(uint160(address(this)))));
        assertEq(messenger.fee(), 50000);
        assertEq(messenger.hook(), hex"636374702d666f72776172640000000000000000000000000000000000000000");
        vm.expectRevert(RailorCctpFunding.AlreadyInitiated.selector);
        gateway.fund(f);
    }

    function testBase() public {
        f.domain = 6;
        gateway.fund(f);
        assertEq(messenger.domain(), 6);
    }

    function testSolana() public {
        f.domain = 5;
        vm.expectRevert(RailorCctpFunding.InvalidRequest.selector);
        gateway.fund(f);
        f.solanaOwner = bytes32("owner");
        f.solanaAta = bytes32("ata");
        gateway.fund(f);
        assertEq(messenger.recipient(), f.solanaAta);
        assertEq(
            messenger.hook(),
            abi.encodePacked(hex"636374702d666f7277617264000000000000000000000000000000000000002101", f.solanaOwner)
        );
    }

    function testRevertedBurnRollsBackSwap() public {
        messenger.pause();
        vm.expectRevert("paused");
        gateway.fund(f);
        assertEq(usdt.balanceOf(address(this)), 200e6);
        assertFalse(gateway.initiated(address(this), f.order));
    }

    function testShortSwapReverts() public {
        router.setUnderpay();
        vm.expectRevert(RailorCctpFunding.BalanceMismatch.selector);
        gateway.fund(f);
    }

    function testMaxSpend() public {
        f.maxUsdt = 100e6;
        vm.expectRevert("slippage");
        gateway.fund(f);
    }

    function testExpired() public {
        vm.warp(f.deadline + 1);
        vm.expectRevert(RailorCctpFunding.InvalidRequest.selector);
        gateway.fund(f);
    }

    function testFuzzOtherDomains(uint32 domain) public {
        vm.assume(domain != 5 && domain != 6 && domain != 26);
        f.domain = domain;
        vm.expectRevert(RailorCctpFunding.InvalidRequest.selector);
        gateway.fund(f);
    }
}

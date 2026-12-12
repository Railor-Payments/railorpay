// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IExactOutputRouter {
    struct ExactOutputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 deadline;
        uint256 amountOut;
        uint256 amountInMaximum;
        uint160 sqrtPriceLimitX96;
    }

    function exactOutputSingle(ExactOutputSingleParams calldata params) external payable returns (uint256);
}

interface ITokenMessengerV2 {
    function depositForBurnWithHook(
        uint256 amount,
        uint32 destinationDomain,
        bytes32 mintRecipient,
        address burnToken,
        bytes32 destinationCaller,
        uint256 maxFee,
        uint32 minFinalityThreshold,
        bytes calldata hookData
    ) external;
}

/// @notice Ethereum USDT -> native USDC -> Circle CCTP v2 forwarding to the customer's wallet.
/// @dev A successful call proves source funding only. Checkout still requires a destination payment.
contract RailorCctpFunding is ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public constant USDT = IERC20(0xdAC17F958D2ee523a2206206994597C13D831ec7);
    IERC20 public constant USDC = IERC20(0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48);
    IExactOutputRouter public constant ROUTER = IExactOutputRouter(0xE592427A0AEce92De3Edee1F18E0157C05861564);
    ITokenMessengerV2 public constant MESSENGER = ITokenMessengerV2(0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d);

    struct Funding {
        bytes32 order;
        uint32 domain;
        bytes32 solanaOwner;
        bytes32 solanaAta;
        uint256 minimumUsdc;
        uint256 maxBridgeFee;
        uint256 maxUsdt;
        uint256 deadline;
    }

    mapping(address => mapping(bytes32 => bool)) public initiated;
    event FundingInitiated(
        bytes32 indexed order,
        address indexed payer,
        uint32 indexed domain,
        bytes32 recipient,
        uint256 spentUsdt,
        uint256 burnedUsdc,
        uint256 maxFee
    );

    error InvalidRequest();
    error AlreadyInitiated();
    error BalanceMismatch();

    constructor() {
        if (block.chainid != 1) revert InvalidRequest();
    }

    function fund(Funding calldata f) external nonReentrant {
        if (
            f.order == 0 || f.minimumUsdc == 0 || f.maxUsdt == 0 || f.deadline < block.timestamp
                || f.deadline > block.timestamp + 15 minutes
        ) revert InvalidRequest();
        if (initiated[msg.sender][f.order]) revert AlreadyInitiated();
        (bytes32 recipient, bytes memory hook) = _destination(f);
        initiated[msg.sender][f.order] = true;

        uint256 burnAmount = f.minimumUsdc + f.maxBridgeFee;
        uint256 prior = USDC.balanceOf(address(this));
        uint256 spent = _swap(f, burnAmount);
        if (USDC.balanceOf(address(this)) != prior + burnAmount) revert BalanceMismatch();

        USDC.forceApprove(address(MESSENGER), burnAmount);
        MESSENGER.depositForBurnWithHook(
            burnAmount, f.domain, recipient, address(USDC), bytes32(0), f.maxBridgeFee, 1000, hook
        );
        USDC.forceApprove(address(MESSENGER), 0);
        if (USDC.balanceOf(address(this)) != prior) revert BalanceMismatch();
        emit FundingInitiated(f.order, msg.sender, f.domain, recipient, spent, burnAmount, f.maxBridgeFee);
    }

    function _swap(Funding calldata f, uint256 amountOut) private returns (uint256 spent) {
        uint256 prior = USDT.balanceOf(address(this));
        USDT.safeTransferFrom(msg.sender, address(this), f.maxUsdt);
        if (USDT.balanceOf(address(this)) != prior + f.maxUsdt) revert BalanceMismatch();
        USDT.forceApprove(address(ROUTER), f.maxUsdt);
        spent = ROUTER.exactOutputSingle(
            IExactOutputRouter.ExactOutputSingleParams({
                tokenIn: address(USDT),
                tokenOut: address(USDC),
                fee: 100,
                recipient: address(this),
                deadline: f.deadline,
                amountOut: amountOut,
                amountInMaximum: f.maxUsdt,
                sqrtPriceLimitX96: 0
            })
        );
        USDT.forceApprove(address(ROUTER), 0);
        if (spent == 0 || spent > f.maxUsdt) revert BalanceMismatch();
        if (spent < f.maxUsdt) USDT.safeTransfer(msg.sender, f.maxUsdt - spent);
        if (USDT.balanceOf(address(this)) != prior) revert BalanceMismatch();
    }

    function _destination(Funding calldata f) private view returns (bytes32, bytes memory) {
        // Circle Forwarding Service v0. Solana requires the USDC ATA, never the owner as recipient.
        bytes24 magic = "cctp-forward";
        if (f.domain == 5) {
            if (f.solanaOwner == 0 || f.solanaAta == 0 || f.solanaOwner == f.solanaAta) revert InvalidRequest();
            return (f.solanaAta, abi.encodePacked(magic, uint32(0), uint32(33), uint8(1), f.solanaOwner));
        }
        if ((f.domain != 6 && f.domain != 26) || f.solanaOwner != 0 || f.solanaAta != 0) revert InvalidRequest();
        return (bytes32(uint256(uint160(msg.sender))), abi.encodePacked(magic, uint64(0)));
    }
}

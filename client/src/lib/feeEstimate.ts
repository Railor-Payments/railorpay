import { parseUnits } from "viem";
import { checkoutAmounts } from "../../../shared/checkoutFee";

const group = new Intl.NumberFormat("en-US");
const scale = BigInt(1_000_000);

function display(value: bigint) {
  const decimals = (value % scale).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0");
  return group.format(value / scale) + "." + decimals;
}

export function estimateFees(input: string, orders: string) {
  const amount = input.trim().replace(/\.$/, "");
  if (!/^\d{1,12}(?:\.\d{1,6})?$/.test(amount) || parseUnits(amount, 6) === BigInt(0)) return null;
  if (!/^[1-9]\d{0,5}$/.test(orders)) return null;

  // The checkout rounds each individual fee. Multiplying gross volume first would
  // overstate or understate fees for small orders. Keep token units exact throughout.
  const count = BigInt(orders);
  const { fee, net } = checkoutAmounts(amount);
  const cost = parseUnits(fee, 6);
  const share = parseUnits(net, 6);
  return {
    perPayment: display(cost),
    perReceipt: display(share),
    gross: display((share + cost) * count),
    fees: display(cost * count),
    total: display(share * count),
  };
}

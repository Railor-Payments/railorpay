/** The SDK files served from /sdk. Every install command in the product reads this. */
const origin = "https://pay.railor.xyz";
const node = "/sdk/railorpay-0.6.0.tgz";
const python = "/sdk/railorpay-0.6.0-py3-none-any.whl";
export const sdk = {
  node: { file: node, install: "npm install " + origin + node },
  python: { file: python, install: "pip install " + origin + python },
};

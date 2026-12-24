**Demo video (2:07, narrated)**

https://github.com/user-attachments/assets/311dc70b-bc35-40fa-9b12-4b73d0b2cd6f

[Download the MP4](docs/demo.mp4?raw=true)

# Type Tray

**Pick a type in a Stellar contract. See every function input and result that carries it, with
the exact path to each.**

Type Tray reads the interface a deployed Testnet contract publishes and runs the lookup backwards:
you start from a type such as `Lane`, not from a function, and get

```
label → job → lane
preferred → result → optional value
```

It runs as a web page and as a command line with JSON output.

## Problem

Client bindings are generated from the interface a contract publishes
([SEP-48](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0048.md),
[Stellar CLI](https://developers.stellar.org/docs/tools/cli/stellar-cli)). When a custom type
changes, a developer has to find every function that mentions it, including the ones where it sits
two or three levels down: inside a request record, an optional result, a map value or one case of a
union. Reading the signatures one at a time does not show those.

**Who it is for:** developers who keep client code for a Stellar contract up to date.

**What already exists:**
[Stellar Lab's Contract Explorer](https://developers.stellar.org/docs/tools/lab/smart-contracts/contract-explorer)
shows a contract's whole spec (as an interface, JSON or XDR) and its client bindings.
[Soroban Contract Explorer](https://github.com/ShippedLabs/Soroban-Contract-Explorer/blob/main/docs/documentation.md)
lists each callable function and renders a form for its parameters. Neither of those pages
describes a lookup that starts from a type. That is all I checked, so I make no claim to be first.
I also did no user research: the need is argued from how bindings work, not measured.

## Run it

Needs Node 22.12 or later.

```bash
git clone https://github.com/dnxtech/stellar-type-tray.git && cd stellar-type-tray
npm ci --ignore-scripts
npm start
```

Open <http://localhost:4302>. The teaching contract is read from Testnet straight away: click
**Lane**. Then try **Every type shape**, or paste any Testnet contract ID.

### Command line

After `npm run build`:

```bash
node bin/type-tray.js reach teaching Lane
node bin/type-tray.js types shapes
node bin/type-tray.js reach CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD SoroswapRouterError --json
```

`--wasm <file>` reads a local build instead. Exit status is `0` for a complete answer, `2` for
"cannot verify" and `1` for a usage mistake, so a script or CI job can tell them apart.

## What it does

- **Reverse lookup with exact paths** through structs, tuple structs, unions with data, `option`,
  `result`, `vec`, `map` and tuples, to any depth. Recursive and mutually recursive types are
  reported once and marked as repeating. Enums and error enums can be looked up too.
- **Says when it cannot know.** The answer is "complete" only if every type reachable from every
  signature has exactly one definition. A missing or conflicting definition, something that cannot
  be decoded, too many paths to list, or (for an error enum) the anonymous built-in `error` type
  gives **cannot verify**. Paths found so far are then shown as a partial list, never as complete.
- **Shows where the answer came from.** Each read fetches the contract instance, then the Wasm it
  currently names, checks the hash, and decodes the `contractspecv0` section. A failed, expired or
  older-than-two-minutes read lights no paths.
- **Checks the creation transaction** of the two example contracts against Horizon: it recomputes
  the contract ID from the deployer and salt in that transaction.
- **Local test.** For the teaching contract, buttons remove or redirect `Job.lane` in a copy of
  the interface, so you can watch the result change. It is labeled as not being Testnet evidence.

## On Testnet

Recorded in [`deployments/testnet.json`](deployments/testnet.json).

|                      | Teaching contract                                                                                                                                                       | Every type shape                                                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract ID          | [`CA45HIR55VT3UCUA6GFFZWGUE75B2OX4VRS5HOVHFNOHSTUCVTLRZIHO`](https://stellar.expert/explorer/testnet/contract/CA45HIR55VT3UCUA6GFFZWGUE75B2OX4VRS5HOVHFNOHSTUCVTLRZIHO) | [`CBOTCD2HRUCLIELWB2ZO7YX32LHIUAPVFRG6WEON3YVQ4MKPC4SHGWSU`](https://stellar.expert/explorer/testnet/contract/CBOTCD2HRUCLIELWB2ZO7YX32LHIUAPVFRG6WEON3YVQ4MKPC4SHGWSU) |
| Creation transaction | [`3473f40b…c317`](https://stellar.expert/explorer/testnet/tx/3473f40ba4fe2846c7d2783f0d01d2c31151672745be9bfefe7f487de15bc317)                                          | [`7e83aa6a…f4e9`](https://stellar.expert/explorer/testnet/tx/7e83aa6a51a8a5d1aef2f97af6504deb21366d868410a75ab0741de7b1b9f4e9)                                          |
| Wasm hash            | `df770300761f255b7002a3fd0aeda9452a66a79192bd243a33a61c6323da0d80`                                                                                                      | `f5d62335c720d239d6a8ab7cd9112b0998045dd16b290e327df41c6ab38eee75`                                                                                                      |

Both instances and their code were extended on 23 December 2026 to about 115 days.

The lookup was also compared with an independent reading of third-party Testnet contracts:
[`docs/real-contracts.md`](docs/real-contracts.md).

### Redeploy after a Testnet reset

```bash
npm run deploy:testnet
```

This creates a throwaway key if there is none (in `../.keys/`, outside the repository, or at
`TYPE_TRAY_KEY_FILE`), funds it from Friendbot, deploys the Wasm in `fixtures/`, extends its
lifetime and rewrites `deployments/testnet.json`. Then run `npm start` again.

## Develop

```bash
npm run typecheck
npm run format:check
npm test              # logic, offline
npm run test:browser  # the page, in your installed Google Chrome, offline
npm run test:live     # the recorded deployments, on Testnet
npm run crosscheck    # third-party contracts; needs the Stellar CLI
```

Contracts (Rust 1.91 or later, target `wasm32v1-none`, Stellar CLI 30):

```bash
cargo test
stellar contract build
```

| Folder               | Holds                                                           |
| -------------------- | --------------------------------------------------------------- |
| `src/spec`           | Decoding the published interface and the reverse lookup         |
| `src/chain`          | Live reads and the creation-transaction check                   |
| `src/web`, `src/cli` | The page and the command line                                   |
| `contracts`          | The teaching contract and the all-shapes contract               |
| `fixtures`           | Built Wasm and answers recorded from Testnet, for offline tests |

## Limits

- **Declared types only.** It says nothing about what a function does, what it calls, or what it
  stores. A value passed as untyped `val`, or packed into `bytes`, names no type.
- **Function inputs and results only.** Events that carry a type are not listed.
- **Testnet only.**
- **Cannot verify is common for some contracts.** Account contracts often refer to the built-in
  `Context` type without defining it, and older SDKs write some errors as the anonymous `error`
  type.
- Built-in asset contracts publish no interface in their code, and contracts whose executable is a
  reference to another are not followed.
- Contracts whose code or instance has expired cannot be read.
- Not hosted anywhere: you run it yourself.

MIT licensed. See [LICENSE](LICENSE).

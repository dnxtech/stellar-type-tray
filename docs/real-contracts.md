# Checked against real Testnet contracts

Run on 23 December 2026 with `npm run crosscheck -- 150`.

For each contract, Type Tray’s answer for every declared type was compared with an
independent reading: the interface as printed by `stellar contract info interface`
(Stellar CLI 30.0.1), walked by a separate, simpler rule. The two must name the same
inputs and results. The comparison checks which slots carry a type, not the wording
of each path.

| Result                         | Count |
| ------------------------------ | ----- |
| Contracts compared             | 50    |
| Type lookups compared          | 434   |
| Disagreements                  | 0     |
| Answered "complete"            | 428   |
| Answered "cannot verify"       | 6     |
| Sampled contracts not compared | 107   |

Of the contracts not compared, 105 had expired on Testnet and 2 publish no
interface Type Tray can follow; both are reported as "cannot verify".
The "cannot verify" lookups came from a type that is referred to but not defined
(5) and from the built-in `error` type hiding which error is meant (1).

The sample is the first distinct Wasm hashes in Stellar Expert’s Testnet contract
list, so it is not a survey of the network.

## Named contracts

Addresses come from the projects’ own published Testnet files or their public docs.

| Contract              | ID                                                                                                                       | Result                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Soroswap router       | [`CCJUD55A…`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) | 20 functions, 7 types, 20 paths, 0 cannot verify  |
| Soroswap factory      | [`CDP3HMUH…`](https://stellar.expert/explorer/testnet/contract/CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY) | 12 functions, 9 types, 12 paths, 0 cannot verify  |
| Blend V2 pool         | [`CCEBVDYM…`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) | 27 functions, 19 types, 18 paths, 0 cannot verify |
| Blend V2 pool factory | [`CDV6RX4C…`](https://stellar.expert/explorer/testnet/contract/CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6) | 3 functions, 3 types, 1 paths, 0 cannot verify    |
| Blend V2 backstop     | [`CBDVWXT4…`](https://stellar.expert/explorer/testnet/contract/CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA) | 17 functions, 11 types, 4 paths, 0 cannot verify  |
| Blend emitter         | [`CC3WJVJI…`](https://stellar.expert/explorer/testnet/contract/CC3WJVJINN4E3LPMNTWKK7LQZLYDQMZHZA7EZGXATPHHBPKNZRIO3KZ6) | 9 functions, 3 types, 1 paths, 0 cannot verify    |
| Comet pool            | [`CA5UTUUP…`](https://stellar.expert/explorer/testnet/contract/CA5UTUUPHYL5K22UBRUVC37EARZUGYOSGK3IKIXG2JLCC5ZZLI4BDWDM) | 30 functions, 12 types, 0 paths, 0 cannot verify  |
| Reflector oracle      | [`CAVLP5DH…`](https://stellar.expert/explorer/testnet/contract/CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP) | 23 functions, 6 types, 18 paths, 0 cannot verify  |     | Contract | ID  | Result |
| ---                   | ---                                                                                                                      | ---                                               |
| Soroswap router       | [`CCJUD55A…`](https://stellar.expert/explorer/testnet/contract/CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD) | 20 functions, 7 types, 20 paths, 0 cannot verify  |
| Soroswap factory      | [`CDP3HMUH…`](https://stellar.expert/explorer/testnet/contract/CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY) | 12 functions, 9 types, 12 paths, 0 cannot verify  |
| Blend V2 pool         | [`CCEBVDYM…`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) | 27 functions, 19 types, 18 paths, 0 cannot verify |
| Blend V2 pool factory | [`CDV6RX4C…`](https://stellar.expert/explorer/testnet/contract/CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6) | 3 functions, 3 types, 1 paths, 0 cannot verify    |
| Blend V2 backstop     | [`CBDVWXT4…`](https://stellar.expert/explorer/testnet/contract/CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA) | 17 functions, 11 types, 4 paths, 0 cannot verify  |
| Blend emitter         | [`CC3WJVJI…`](https://stellar.expert/explorer/testnet/contract/CC3WJVJINN4E3LPMNTWKK7LQZLYDQMZHZA7EZGXATPHHBPKNZRIO3KZ6) | 9 functions, 3 types, 1 paths, 0 cannot verify    |
| Comet pool            | [`CA5UTUUP…`](https://stellar.expert/explorer/testnet/contract/CA5UTUUPHYL5K22UBRUVC37EARZUGYOSGK3IKIXG2JLCC5ZZLI4BDWDM) | 30 functions, 12 types, 0 paths, 0 cannot verify  |

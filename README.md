# eink-next market

Static application catalog for eink-next devices, served with GitHub Pages:

    https://frybug-max.github.io/eink-next-market/catalog.json

`catalog.json` lists apps and their releases; release files live under
`packages/<id>/<version>/`. Every binary is identified by its SHA-256, which the device
verifies before installing. Signatures are Ed25519: release manifests (`<target>.manifest.sig`) carry the eink-next
publisher key (id `5c60342111ed34d7`); the catalog (`catalog.json.sig`) and the
entitlements granted after review (`<target>.entitlements.json` + `.sig`, restricted
capabilities such as follow mode or shared files) carry the market key (id
`43b92ad48e3cfbcf`). Devices refuse unsigned or mismatching files unless the user enables
"Allow unknown sources", and grant restricted capabilities only through entitlements (or
developer mode).

## web/

The web 墨伴 (the companion app in a phone's or computer's browser, opened from the device itself). `latest.json`
names the newest build with the SHA-256 of its large files; `<build>/` holds that build, the large files gzipped
(`.gz`), which the device's page unpacks and checks. Phones fetch it from here when they are online, else from the
device's card (`eink-next/web/`). A build already on devices stays here.

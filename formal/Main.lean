-- SPDX-License-Identifier: AGPL-3.0-only
import BudgetApp

open BudgetApp.Export

private def writeText (path : System.FilePath) (content : String) : IO Unit := do
  if let some parent := path.parent then
    IO.FS.createDirAll parent
  IO.FS.writeFile path (content ++ "\n")

def main : IO UInt32 := do
  writeText "dist/verified_certificate.json" verifiedCertificateJson
  writeText "dist/test_vectors.json" testVectorsJson
  writeText "../tests/tea/generated/sut.yaml" teaSutYaml
  writeText "../tests/tea/generated/fv_contract_suite.tea" teaContractSuite
  IO.println "{\"ok\": true, \"emitted\": [\"dist/verified_certificate.json\", \"dist/test_vectors.json\", \"../tests/tea/generated/sut.yaml\", \"../tests/tea/generated/fv_contract_suite.tea\"]}"
  return 0

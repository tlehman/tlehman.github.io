# A Fixed-Point Characterization of the Continuum in Lean 4

From this directory, with Elan installed, run:

```sh
lake exe cache get
lake build
```

Import `Continuum` to use the development. The theorem
`Continuum.continuumProblem_continuumIndex` is in `Continuum/Cardinals.lean`.
The forcing obstruction `Continuum.no_uniform_ground_continuumIndex` is in
`Continuum.lean`.

The Flypitch modules are adapted from Ian Klatzco's Lean 4 port of work by
Jesse Michael Han and Floris van Doorn. See the source headers and LICENSE-Flypitch.

/-
Copyright (c) 2019 The Flypitch Project. All rights reserved.
Released under Apache 2.0 license as described in the file LICENSE.

Authors: Jesse Han, Floris van Doorn
Lean 4 port: Ian Klatzco, Claude
Adapted for Lean and Mathlib 4.36 in the continuum project.
-/
import Flypitch4.Zfc

open Fol bSet

/-- Boolean-valued soundness: if a sentence is provable, then it is forced in any
    boolean-valued model. -/
theorem boolean_valued_soundness_theorem {L : Language} {β : Type*}
    [CompleteBooleanAlgebra β] {T : SentTheory L} {A : sentence L}
    (H : T ⊢ₛ' A) : T ⊨[β] A :=
  forced_of_bsatisfied (boolean_formula_soundness (β := β) (Classical.choice H))

/-- The Fundamental Theorem of Forcing: bSet β is a boolean-valued model of ZFC
    for any nontrivial complete boolean algebra β. -/
theorem fundamental_theorem_of_forcing {β : Type 0} [NontrivialCompleteBooleanAlgebra β] :
    ⊤ ⊩ₜ[V β] ZFC :=
  bSet_models_ZFC (β := β)

/-- ZFC is consistent (witnessed by a boolean-valued model). -/
theorem ZFC_is_consistent {β : Type 0} [NontrivialCompleteBooleanAlgebra β] :
    SentTheory.is_consistent ZFC :=
  consis_of_exists_bmodel (β := β) (S := V β) bSet_models_ZFC

/-- The Continuum Hypothesis is not provable from ZFC. -/
theorem CH_unprovable : ¬ (ZFC ⊢ₛ' CH_f) :=
  CH_f_unprovable

/-- The negation of the Continuum Hypothesis is not provable from ZFC. -/
theorem neg_CH_unprovable : ¬ (ZFC ⊢ₛ' (bd_not CH_f : sentence L_ZFC)) :=
  neg_CH_f_unprovable

/-- A sentence f is independent of theory T if neither f nor ¬f is provable from T. -/
def independent {L : Language} (T : SentTheory L) (f : sentence L) : Prop :=
  (¬ T ⊢ₛ' f) ∧ (¬ T ⊢ₛ' (bd_not f : sentence L))

/-- The Continuum Hypothesis is independent of ZFC. -/
theorem independence_of_CH : independent ZFC CH_f :=
  ⟨CH_unprovable, neg_CH_unprovable⟩

/-- info: 'independence_of_CH' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in
#print axioms independence_of_CH

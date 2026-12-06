import Continuum.Cardinals
import Flypitch4.Summary

namespace Continuum

open Fol

/-- To establish independence of another sentence, it suffices to find
nonzero conditions forcing opposite answers in Boolean-valued ZFC universes. -/
theorem independent_of_opposing_conditions {φ : sentence L_ZFC}
    {B C : Type} [NontrivialCompleteBooleanAlgebra B] [NontrivialCompleteBooleanAlgebra C]
    {b : B} {c : C} (hb : ⊥ < b) (hc : ⊥ < c)
    (hneg : b ⊩[V B] (bd_not φ : sentence L_ZFC)) (hpos : c ⊩[V C] φ) :
    independent ZFC φ :=
  ⟨unprovable_of_model_neg (V B) bSet_models_ZFC hb hneg,
   unprovable_of_model_neg (V C) bSet_models_ZFC hc (forced_in_not.mpr hpos)⟩

example : independent ZFC CH_f :=
  independent_of_opposing_conditions nontrivial_bot_lt_top nontrivial_bot_lt_top
    V_𝔹_cohen_models_neg_CH V_𝔹_collapse_models_CH

open bSet collapse_algebra

/-- A ground-model ordinal cannot be the continuum index in every forcing model:
even the necessary test "the index equals one iff CH" fails in one of them.
Here `check` embeds a ground-model set into the Boolean-valued universe. -/
theorem no_uniform_ground_continuumIndex (α : Ordinal.{0}) :
    ¬ ∀ (B : Type) [NontrivialCompleteBooleanAlgebra B],
      ⟦CH_f⟧[V B] = ((check (PSet.ordinalMk α) : bSet B) =ᴮ check (PSet.ordinalMk 1)) := by
  intro uniform
  have hcollapse := V_𝔹_collapse_models_CH
  change ⊤ ≤ ⟦CH_f⟧[V 𝔹_collapse] at hcollapse
  rw [uniform] at hcollapse
  have heq := check_eq_reflect nontrivial_bot_lt_top hcollapse
  have hcohen := V_𝔹_cohen_models_neg_CH
  change ⊤ ≤ ⟦(bd_not CH_f : sentence L_ZFC)⟧[V 𝔹_cohen] at hcohen
  rw [boolean_realize_sentence_not, uniform, check_bv_eq_top_of_equiv heq] at hcohen
  simp at hcohen

end Continuum

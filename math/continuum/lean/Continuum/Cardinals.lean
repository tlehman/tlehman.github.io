module

public import Mathlib.SetTheory.Cardinal.Continuum
public import Mathlib.SetTheory.Cardinal.Cofinality.Ordinal

@[expose] public section

namespace Continuum

open Cardinal
universe u v

/-- The candidate value of the powerset at the infinite cardinal κ. -/
def PowerValue (κ : Cardinal.{u}) (α : Ordinal.{u}) : Prop :=
  aleph α = 2 ^ κ

/-- At ℵ₀, this is the assertion that the continuum is the α-th aleph. -/
abbrev ContinuumProblem (α : Ordinal.{u}) := PowerValue ℵ₀ α

theorem continuumProblem_one_iff : ContinuumProblem.{u} 1 ↔ aleph 1 = continuum.{u} := Iff.rfl

theorem existsUnique_powerValue (κ : Cardinal.{u}) (hκ : ℵ₀ ≤ κ) :
    ∃! α, PowerValue κ α := by
  obtain ⟨α, hα⟩ := mem_range_aleph_iff.mpr (hκ.trans (cantor κ).le)
  exact ⟨α, hα, fun _ h => aleph.injective (h.trans hα.symm)⟩

/-- For infinite κ, its powerset is the first aleph closed in size under κ-sequences. -/
theorem PowerValue.isLeast_fixedPoint {κ : Cardinal.{u}} {α : Ordinal.{u}}
    (h : PowerValue κ α) (hκ : ℵ₀ ≤ κ) :
    IsLeast {β : Ordinal | aleph β ^ κ = aleph β} α := by
  change aleph α = 2 ^ κ at h
  constructor
  · change aleph α ^ κ = aleph α
    rw [h, ← Cardinal.power_mul, Cardinal.mul_eq_self hκ]
  · intro β hβ
    change aleph β ^ κ = aleph β at hβ
    apply aleph_le_aleph.mp
    calc
      aleph α = 2 ^ κ := h
      _ ≤ aleph β ^ κ := power_le_power_right (natCast_le_aleph0.trans (aleph0_le_aleph β))
      _ = aleph β := hβ

/-- For infinite κ, the least index β such that forming κ-sequences does not
increase the size of the β-th aleph. -/
noncomputable def powerIndex (κ : Cardinal.{u}) : Ordinal.{u} :=
  sInf {β : Ordinal | aleph β ^ κ = aleph β}

theorem powerValue_iff_eq_powerIndex {κ : Cardinal.{u}} (hκ : ℵ₀ ≤ κ) {α : Ordinal.{u}} :
    PowerValue κ α ↔ α = powerIndex κ := by
  obtain ⟨β, hβ, unique⟩ := existsUnique_powerValue κ hκ
  have hmin : powerIndex κ = β := (hβ.isLeast_fixedPoint hκ).csInf_eq
  rw [hmin]
  exact ⟨unique α, fun h => h ▸ hβ⟩

noncomputable abbrev continuumIndex : Ordinal.{u} := powerIndex ℵ₀

theorem continuumProblem_iff {α : Ordinal.{u}} :
    ContinuumProblem α ↔ α = continuumIndex :=
  powerValue_iff_eq_powerIndex le_rfl

theorem continuumProblem_continuumIndex : ContinuumProblem.{u} continuumIndex :=
  continuumProblem_iff.mpr rfl

theorem continuumIndex_eq_one_iff : continuumIndex.{u} = 1 ↔ aleph 1 = continuum.{u} :=
  eq_comm.trans (continuumProblem_iff.symm.trans continuumProblem_one_iff)

/-- Moving to a higher Lean universe preserves the answer. -/
theorem lift_continuumIndex : Ordinal.lift.{v} continuumIndex.{u} = continuumIndex := by
  apply continuumProblem_iff.mp
  change aleph (Ordinal.lift continuumIndex) = continuum
  rw [← lift_aleph, show aleph continuumIndex = continuum from continuumProblem_continuumIndex,
    lift_continuum]

/-- König's bound excludes every proposed value of cofinality at most κ. -/
theorem lt_cofinality_of_powerValue {κ : Cardinal.{u}} {α : Ordinal.{u}}
    (hκ : ℵ₀ ≤ κ) (h : PowerValue κ α) : κ < (aleph α).ord.cof := by
  rw [show aleph α = 2 ^ κ from h]
  exact lt_cof_ord_power hκ one_lt_two

/-- A limit index for the continuum must itself have uncountable cofinality. -/
theorem lt_cofinality_of_continuumProblem_limit {α : Ordinal.{u}}
    (hlim : Order.IsSuccLimit α) (h : ContinuumProblem α) : ℵ₀ < α.cof := by
  simpa only [ord_aleph, Ordinal.cof_omega hlim] using lt_cofinality_of_powerValue le_rfl h

/-- The first limit aleph is excluded as the size of the continuum. -/
theorem not_continuumProblem_omega : ¬ ContinuumProblem.{u} Ordinal.omega0 := by
  intro h
  simpa using lt_cofinality_of_continuumProblem_limit Ordinal.isSuccLimit_omega0 h

theorem powerValue_monotone {κ μ : Cardinal.{u}} {α β : Ordinal.{u}}
    (h : κ ≤ μ) (hα : PowerValue κ α) (hβ : PowerValue μ β) : α ≤ β := by
  apply aleph_le_aleph.mp
  rw [show aleph α = 2 ^ κ from hα, show aleph β = 2 ^ μ from hβ]
  exact power_le_power_left two_ne_zero h

end Continuum

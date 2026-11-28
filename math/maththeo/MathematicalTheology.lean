/- A reconstruction of Proslogion II and a finite, Thomistic-inspired model.
   Run with `lean MathematicalTheology.lean` (Lean 4, core library only). -/
namespace MathematicalTheology

universe u v w

/-- C ranges over conceivable candidates. Actual says which are realized. -/
structure Ontology (C : Type u) where
  Actual : C → Prop
  Greater : C → C → Prop

def Ontology.Unsurpassable {C : Type u} (O : Ontology C) (c : C) : Prop :=
  ∀ d, ¬ O.Greater d c

def Ontology.Bridge {C : Type u} (O : Ontology C) : Prop :=
  ∀ c, ¬ O.Actual c → ∃ d, O.Greater d c

def Ontology.Divine {C : Type u} (O : Ontology C) (c : C) : Prop :=
  O.Actual c ∧ O.Unsurpassable c

/-- The chapter II reductio. The bridge is a premise, and only its instance at g is used. -/
theorem anselm {C : Type u} (O : Ontology C) (g : C)
    (maximal : O.Unsurpassable g) (bridge : O.Bridge) : O.Divine g := by
  refine ⟨Classical.byContradiction ?_, maximal⟩
  intro unreal
  obtain ⟨d, greater⟩ := bridge g unreal
  exact maximal d greater

/-- Classically, the bridge says exactly that every unsurpassable candidate is actual. -/
theorem bridgeIffAllMaximaActual {C : Type u} (O : Ontology C) :
    O.Bridge ↔ ∀ c, O.Unsurpassable c → O.Actual c := by
  constructor
  · intro bridge c maximal
    exact (anselm O c maximal bridge).1
  · intro maxima c unreal
    apply Classical.byContradiction
    intro noGreater
    apply unreal
    exact maxima c (fun d greater => noGreater ⟨d, greater⟩)

/-- A model of the two premises with one actual unsurpassable candidate.
    An ordinary candidate is actual too, so actuality and divinity differ. -/
inductive Candidate where
  | imagined | ordinary | unsurpassable
  deriving DecidableEq

def rank : Candidate → Nat
  | .imagined => 0
  | .ordinary => 1
  | .unsurpassable => 2

def exampleOntology : Ontology Candidate where
  Actual c := c ≠ .imagined
  Greater d c := rank c < rank d

theorem exampleMaximal : exampleOntology.Unsurpassable .unsurpassable := by
  intro d
  change ¬ rank .unsurpassable < rank d
  cases d <;> decide

theorem exampleBridge : exampleOntology.Bridge := by
  intro c unreal
  change ¬ (c ≠ .imagined) at unreal
  cases c with
  | imagined =>
    refine ⟨.unsurpassable, ?_⟩
    change rank .imagined < rank .unsurpassable
    decide
  | ordinary => exact False.elim (unreal (by decide))
  | unsurpassable => exact False.elim (unreal (by decide))

/-- Maximality alone leaves open whether the maximal candidate is actual. -/
def withoutBridge : Ontology Candidate :=
  { exampleOntology with Actual := fun c => c = .ordinary }

theorem maximalWithoutActuality :
    withoutBridge.Unsurpassable .unsurpassable ∧
      ¬ (∃ c, withoutBridge.Divine c) := by
  refine ⟨exampleMaximal, ?_⟩
  intro ⟨c, actual, maximal⟩
  change c = .ordinary at actual
  subst c
  exact maximal .unsurpassable (by
    change rank .ordinary < rank .unsurpassable
    decide)

/-- Existence and uniqueness are separate claims. Two incomparable actual
    candidates can both be unsurpassable while satisfying the bridge. -/
theorem premisesAllowTwoMaxima :
    ∃ O : Ontology Bool, O.Bridge ∧ O.Divine false ∧ O.Divine true := by
  let O : Ontology Bool := ⟨fun _ => True, fun _ _ => False⟩
  exact ⟨O, fun _ unreal => False.elim (unreal trivial),
    ⟨trivial, fun _ h => h⟩, ⟨trivial, fun _ h => h⟩⟩

/-- The inhabitant of this subtype furnishes the shared essence in the model. -/
def sharedEssence : {c // exampleOntology.Divine c} :=
  ⟨.unsurpassable, anselm exampleOntology .unsurpassable exampleMaximal exampleBridge⟩

theorem uniqueSharedEssence (e : {c // exampleOntology.Divine c}) : e = sharedEssence := by
  apply Subtype.ext
  obtain ⟨c, actual, maximal⟩ := e
  change c = Candidate.unsurpassable
  cases c with
  | imagined => exact False.elim (actual rfl)
  | ordinary =>
    apply False.elim
    apply maximal .unsurpassable
    change rank .ordinary < rank .unsurpassable
    decide
  | unsurpassable => rfl

def ExactlyThree (P : Type v) : Prop :=
  ∃ f s h : P, f ≠ s ∧ f ≠ h ∧ s ≠ h ∧ ∀ p : P, p = f ∨ p = s ∨ p = h

inductive Person where
  | father | son | spirit
  deriving DecidableEq

theorem exactlyThreePersons : ExactlyThree Person := by
  refine ⟨.father, .son, .spirit, by decide, by decide, by decide, ?_⟩
  intro p
  cases p <;> simp

def essence (_ : Person) : {c // exampleOntology.Divine c} := sharedEssence

def Consubstantial (p q : Person) : Prop := essence p = essence q

/- The groupoid of a map e has a unique arrow precisely when the images agree. -/
namespace EssenceGroupoid

variable {P : Type v} {E : Type w} (e : P → E)

def Hom (p q : P) : Type := PLift (e p = e q)

def identity (p : P) : Hom e p p := ⟨rfl⟩

def compose {p q r : P} (f : Hom e p q) (g : Hom e q r) : Hom e p r :=
  ⟨f.down.trans g.down⟩

def inverse {p q : P} (f : Hom e p q) : Hom e q p := ⟨f.down.symm⟩

instance homSubsingleton (p q : P) : Subsingleton (Hom e p q) :=
  ⟨fun ⟨_⟩ ⟨_⟩ => rfl⟩

theorem leftIdentity {p q : P} (f : Hom e p q) :
    compose e (identity e p) f = f := Subsingleton.elim _ _

theorem rightIdentity {p q : P} (f : Hom e p q) :
    compose e f (identity e q) = f := Subsingleton.elim _ _

theorem associative {p q r s : P} (f : Hom e p q) (g : Hom e q r) (h : Hom e r s) :
    compose e (compose e f g) h = compose e f (compose e g h) := Subsingleton.elim _ _

theorem inverseLaws {p q : P} (f : Hom e p q) :
    compose e f (inverse e f) = identity e p ∧
      compose e (inverse e f) f = identity e q :=
  ⟨Subsingleton.elim _ _, Subsingleton.elim _ _⟩

end EssenceGroupoid

theorem allConsubstantial (p q : Person) : Consubstantial p q := rfl

/-- The two processions can be represented by two terms. Spiration has
    joint source participation and a single term for the procession. -/
inductive Procession where
  | generation | spiration
  deriving DecidableEq

def termOf : Procession → Person
  | .generation => .son
  | .spiration => .spirit

def sharesInSource : Procession → Person → Prop
  | .generation, p => p = .father
  | .spiration, p => p = .father ∨ p = .son

theorem oneSpiration :
    termOf .spiration = .spirit ∧
      (∀ a, termOf a = .spirit → a = .spiration) ∧
      sharesInSource .spiration .father ∧ sharesInSource .spiration .son :=
  by
    refine ⟨rfl, ?_, Or.inl rfl, Or.inr rfl⟩
    intro a h
    cases a <;> cases h <;> rfl

inductive RelationOfOrigin where
  | paternity | filiation | activeSpiration | passiveSpiration

def HasRelation : Person → RelationOfOrigin → Prop
  | p, .paternity => sharesInSource .generation p
  | p, .filiation => p = termOf .generation
  | p, .activeSpiration => sharesInSource .spiration p
  | p, .passiveSpiration => p = termOf .spiration

theorem relationsDistinguish (p q : Person)
    (same : ∀ r, HasRelation p r ↔ HasRelation q r) : p = q := by
  cases p with
  | father => exact ((same .paternity).mp rfl).symm
  | son => exact ((same .filiation).mp rfl).symm
  | spirit => exact ((same .passiveSpiration).mp rfl).symm

/-- Anselm's premises, one actual unsurpassable candidate and three distinct
    consubstantial persons with different relations of origin hold together. -/
theorem jointModel :
    exampleOntology.Bridge ∧ (∀ e : {c // exampleOntology.Divine c}, e = sharedEssence) ∧
      ExactlyThree Person ∧ ∀ p q : Person,
        Consubstantial p q ∧ ((∀ r, HasRelation p r ↔ HasRelation q r) → p = q) :=
  ⟨exampleBridge, uniqueSharedEssence, exactlyThreePersons,
    fun p q => ⟨allConsubstantial p q, relationsDistinguish p q⟩⟩

/-- The same ontology and the very same essence admit a one-person model. -/
theorem sameOntologyWithoutTrinity :
    ∃ e : Unit → {c // exampleOntology.Divine c}, (∀ p, e p = sharedEssence) ∧
      ¬ ExactlyThree Unit := by
  refine ⟨fun _ => sharedEssence, fun _ => rfl, ?_⟩
  intro ⟨f, s, _, distinct, _⟩
  exact distinct (Subsingleton.elim f s)

end MathematicalTheology

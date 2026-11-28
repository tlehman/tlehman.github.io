TEXFILE = math_theo.tex
PDF_OUTPUT = math_theo.pdf
HTML_OUTPUT = math_theo.html

LATEX = pdflatex
LATEX_FLAGS = -interaction=nonstopmode -halt-on-error
PANDOC = pandoc
PANDOC_FLAGS = --from latex --to html5 --standalone --mathjax --toc
LEAN = lean
LEANFILE = MathematicalTheology.lean

.PHONY: all pdf html check clean clean-pdf clean-html help

all: pdf html

pdf: $(PDF_OUTPUT)

html: $(HTML_OUTPUT)

$(PDF_OUTPUT): $(TEXFILE) $(LEANFILE) lean-listings.tex
	$(LATEX) $(LATEX_FLAGS) $(TEXFILE)
	$(LATEX) $(LATEX_FLAGS) $(TEXFILE)

$(HTML_OUTPUT): $(TEXFILE) $(LEANFILE) lean-listings.tex lean.xml style.css
	$(PANDOC) $(PANDOC_FLAGS) --syntax-definition=lean.xml --metadata lang=en --css style.css $(TEXFILE) -o $(HTML_OUTPUT)

check:
	$(LEAN) $(LEANFILE)

clean:
	rm -f math_theo.aux math_theo.log math_theo.out math_theo.toc
	rm -f $(PDF_OUTPUT) $(HTML_OUTPUT)

clean-pdf:
	rm -f $(PDF_OUTPUT)

clean-html:
	rm -f $(HTML_OUTPUT)

help:
	@echo "Available targets:"
	@echo "  all        Build the PDF and HTML editions"
	@echo "  pdf        Build the PDF edition"
	@echo "  html       Build the HTML edition"
	@echo "  check      Check the Lean formalization"
	@echo "  clean      Remove generated editions and LaTeX build files"
	@echo "  clean-pdf  Remove the PDF edition"
	@echo "  clean-html Remove the HTML edition"

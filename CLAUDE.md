<!-- spell-checker: ignore typecheck hotspots -->
# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Project Cutie is an implementation of the QTIv3 standard for authoring, displaying, scoring QTI Assessment Items.

QTI Documentation: https://www.imsglobal.org/spec/qti/v3p0/impl

### Design goals

QTI spec compliance is KEY. before making any changes, research the spec and make sure the changes align with the spec requirements.

code quality is important. when making changes, make sure to follow best practices such as DRY and SOLID so that code remains understandable and maintainable.

visual consistency is important. before changing how an interaction looks (its controls, selected state, or how a finished attempt shows the answer key), read [docs/visual-design.md](docs/visual-design.md) and follow its visual cue rules.

### Architecture

The architecture separates response and template processing from the presentational layer using purely stateless and asynchronous functions. This design allows item definitions to be processed securely in a backend environment without exposing them to the interface.

**Key concepts:**
- **Template processing** (server-side): Takes the item definition and current state, produces sanitized QTI XML with:
  - Template variables resolved to their current values
  - Conditional visibility applied based on state
  - Sensitive content stripped (response processing rules, correct answers, hidden feedback, variable declarations)
  - Only presentation-ready content that is safe to expose to the client
- **Response processing** (server-side): A reducer function that accepts current state, item definition, and response submission, then produces a new state
- **Learner state**: A plain object of JSON data (`AttemptState`) representing a learner's attempt at an item, containing opaque variables and standardized completion status
- **Typed values**: Responses and the variables in `AttemptState` carry their QTI types (`TypedValue`, after the QTI 3 Implementation Guide's Appendix C). Never work out a type from a JSON value
- **Client rendering**: Client-side library parses sanitized QTI XML and converts it to HTML, wiring up interaction handlers and serializing responses back to QTI format

**Benefits of XML intermediate format:**
- Platform flexibility for alternative renderers (native mobile, PDF generation, accessibility tools)
- Cleaner security model where server acts as a content filter
- Better testability and separation of concerns

### CI and Quality Checks

```bash
# Run all CI checks (build + lint + typecheck + spelling)
# AVOID doing this, PREFER running checks for the individual package you're working in.
npm run ci

# Individual package CI checks
npm run ci --workspace @openstax/cutie-core
npm run ci --workspace @openstax/cutie-client
npm run ci --workspace @openstax/cutie-editor
npm run ci --workspace @openstax/cutie-example
npm run ci --workspace @openstax/cutie-samples

# Linting
npm run ci:lint --workspace @openstax/cutie-core
npm run ci:lint --workspace @openstax/cutie-client
npm run ci:lint --workspace @openstax/cutie-editor
npm run ci:lint --workspace @openstax/cutie-example
npm run ci:lint --workspace @openstax/cutie-samples

# Type checking
npm run ci:typecheck --workspace @openstax/cutie-core
npm run ci:typecheck --workspace @openstax/cutie-client
npm run ci:typecheck --workspace @openstax/cutie-editor
npm run ci:typecheck --workspace @openstax/cutie-example
npm run ci:typecheck --workspace @openstax/cutie-samples

# Spell checking (root level)
npm run ci:spelling

# Check package version consistency
npm run ci:versions
```

#### Spellcheck

If the spellcheck fails, fix the typos or add spellcheck ignore comments to the top of the files. ONLY update cspell.json for terms used in many files, such as domain-specific terminology or commonly used abbreviations.

## Repository Structure

- **`packages/cutie-core/`**: Server-side QTI processing engine (`@openstax/cutie-core`)
  - Template processing: sanitizes and resolves QTI XML
  - Response processing: scores responses and updates state
  - Dual module format: ESM and CJS
  - TypeScript with strict mode enabled
- **`packages/cutie-client/`**: Client-side rendering library (`@openstax/cutie-client`)
  - Parses sanitized QTI XML and converts to HTML
  - Priority-based handler registry system for extensibility
  - Interaction handlers (currently: error placeholders for unsupported elements)
  - Will serialize user responses to QTI format (future)
  - Dual module format: ESM and CJS
  - TypeScript with strict mode enabled
- **`packages/cutie-example/`**: Example application demonstrating the full stack
  - Vite + React application
  - Shows cutie-core template processing and cutie-client rendering
  - Useful for testing and development
- **`packages/cutie-editor/`**: WYSIWYG QTI item editor (`@openstax/cutie-editor`) 
  - React library exporting Editor component 
- **`packages/cutie-samples/`**: Canonical OpenStax QTI items (`@openstax/cutie-samples`)
  - Item XML plus Markdown authoring guidance for each question type, grouped by category
  - Specs check samples against cutie-core scoring and the cutie-editor response processing classifier
- **`scripts/`**: Build and publishing automation scripts
- **`.github/workflows/`**: CI workflows for lint, tests, and deployment

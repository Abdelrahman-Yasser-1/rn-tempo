# Dynamic forms

## Purpose

The screen that opens a form flow, and the list of flows it can open. The form engine is a shared component, `@shared/components/DynamicForm`. Belongs to the optional `dynamic-forms` module.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `DynamicFormFlowScreen`: Shows the flow with the given id, or an error when no flow has that id.

## Screens and routes

Route `DynamicFormFlow` of the root stack. Open it with `navigate('DynamicFormFlow', { flowId })`.

## Data

No requests. The flows are in `utils/flows.ts`: add yours there. The two demo flows show a flow written in code and one written in JSON.

## Spec

[`specs/dynamic-forms/spec.md`](../../../specs/dynamic-forms/spec.md), with its [design](../../../specs/dynamic-forms/design.md) and [tasks](../../../specs/dynamic-forms/tasks.md).

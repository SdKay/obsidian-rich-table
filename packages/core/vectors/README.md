# Conformance vectors

Each file is a list of cases. A case gives the text of a block and what any implementation of the format must make of it. They are written from the format specification, not from this implementation's output; `spec` names the rule a case rests on, by the section and item of the specification page it is on.

```json
{
  "name": "what the case shows",
  "spec": "读取与写回「版本号」规则 2",
  "input": "the text between the fences",
  "read": { "kind": "table", "version": 3 },
  "ops": [{ "type": "insert-row", "afterRowId": null }],
  "reparsed": { "columns": [{ "id": "c_a", "name": "A" }] },
  "absent": ["sheets[0].version"]
}
```

- `read`: what the block is. `kind` is `table`, `empty`, `too-new` or `unreadable`; a `too-new` block also gives its `version`.
- `ops`: operations applied, in order, before writing.
- `reparsed`: what must be found when the written text is read again. It is compared as a subset: a key that is here must match, a key that is not is not looked at. The text itself is not compared, because the specification lets a writer change key order, quoting and indentation.
- `absent`: paths that must not be found in the written text, such as `sheets[0].version`. A subset cannot say that a key is missing, so this does.

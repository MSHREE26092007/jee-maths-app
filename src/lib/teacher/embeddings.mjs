import { readFileSync } from "node:fs";
import { Tokenizer } from "@huggingface/tokenizers";
import { InferenceSession, Tensor } from "onnxruntime-node";

let model;
export function asset(name) {
  return JSON.parse(readFileSync(process.cwd() + "/.tutor/" + name, "utf8"));
}

async function load() {
  const tokenizer = new Tokenizer(
    asset("tokenizer.json"),
    asset("tokenizer_config.json"),
  );
  const session = await InferenceSession.create(
    process.cwd() + "/.tutor/mini.onnx",
    {
      intraOpNumThreads: 1,
      interOpNumThreads: 1,
      executionProviders: ["cpu"],
    },
  );
  return { tokenizer, session };
}

// Mean pooling over tokens, followed by L2 normalization as in all-MiniLM-L6-v2.
// Index the fixed lesson prompts at build time. Only the query runs in production.
export async function embed(text) {
  const { tokenizer, session } = await (model ??= load());
  const { ids } = tokenizer.encode(text.slice(0, 480));
  if (ids.length > 96) ids.splice(95, ids.length - 96);
  const tensor = (values) =>
    new Tensor("int64", BigInt64Array.from(values, BigInt), [1, ids.length]);
  const { last_hidden_state: state } = await session.run({
    input_ids: tensor(ids),
    token_type_ids: tensor(ids.map(() => 0)),
    attention_mask: tensor(ids.map(() => 1)),
  });
  const vector = Array(state.dims[2]).fill(0);
  for (let i = 0; i < state.data.length; i++)
    vector[i % vector.length] += state.data[i];
  const scale = Math.hypot(...vector);
  return vector.map((x) => x / scale);
}

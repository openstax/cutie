// cspell:ignore Moby
import type { ResponseData } from '@openstax/cutie-core';
import { API_URL, PROMPT_IDS, API_KEY, DEFAULT_MODEL_ID, DEFAULT_FAST_MODEL_ID } from './config';
import { token } from './auth';
import z from 'zod';
import { shuffle } from "./misc";
import { generationExamples } from "../example-items";

const formatExamples = (interactionTypes?: string[]) => {
  let examples = generationExamples;

  if (interactionTypes && interactionTypes.length > 0) {

    examples = examples.filter(ex =>
      ex.interactionTypes.every(type => interactionTypes.includes(type))
    );
    // Fall back to all examples if no matches found
    if (examples.length === 0) {
      examples = generationExamples;
    }
  }
  return shuffle(examples)
    .map(({ name, item, description }, i) => [
      `=== EXAMPLE ${i + 1}: ${name} ===`,
      ...(description ? [`Authoring guidance:\n${description.trim()}`, 'Item:'] : []),
      item.trim(),
    ].join('\n'))
    .join('\n\n');
};

const buildSystemPrompt = (interactionTypes?: string[]) => {
  const typeInstruction = interactionTypes && interactionTypes.length > 0
    ? `Use the following interaction type(s): ${interactionTypes.join(', ')}.`
    : 'Choose the most appropriate interaction type for the topic.';

  return `You are a QTI v3 assessment item generator. Generate valid QTI v3 XML for assessment items.

Requirements:
- Use the QTI v3 namespace: xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
- Include item-body with appropriate interaction(s)
- When an example includes authoring guidance, follow that guidance for items of the same type
- For automatically scored items: include response-declaration with correct-response, outcome-declaration for SCORE, MAXSCORE (its default value is the most SCORE can reach) and FEEDBACK, and feedback (inline, block, or modal) that explains why answers are correct/incorrect
- For items scored by a human grader (a SCORE outcome with external-scored="human", such as extended text): omit the correct response, response processing, and built-in feedback
- Do NOT include images or external resources
- Output ONLY the XML, no explanations or markdown

${typeInstruction} Here are examples of each type:

${formatExamples(interactionTypes)}

Generate an assessment item about the given topic. ${typeInstruction.replace('.', '')} and, for automatically scored items, always include meaningful feedback that explains why answers are correct or incorrect.`;
};

const promptExecuteUrl = (promptType: string): string =>
  `${API_URL}/prompts/${PROMPT_IDS[promptType].toString()}/execute`;

const authorizedFetch = (url: string, options: RequestInit = {}) => {
  const urlToFetch = new URL(url);
  urlToFetch.searchParams.set('api_key', API_KEY);

  const headers = new Headers(options.headers);
  if (token) headers.set('x-launch-token', token);

  return fetch(urlToFetch.toString(), {
    ...options,
    headers,
  });
};

export const generateText = async (modelId: number, promptText: string) => {
  const payload = { input: {prompt: promptText}, modelId };

  const promptUrl = promptExecuteUrl('generate');

  const response = await authorizedFetch(promptUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then(response => response.json() as Promise<{ text: string }>)
  ;

  console.log('Response from AI:', response);

  return response.text;
};

export const generateJson = async <T>(modelId: number, promptText: string, schema: z.ZodType<T>) => {
  const jsonSchema = schema.toJSONSchema();
  const payload = { input: {prompt: promptText}, modelId, jsonSchema };

  const promptUrl = promptExecuteUrl('json');

  const response = await authorizedFetch(promptUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then(response => response.json() as Promise<{ data: T }>)
  ;

  console.log('Response from AI:', response);

  return response.data;
};

function extractXmlFromResponse(text: string): string {
  // Strip markdown code blocks if present
  const codeBlockMatch = text.match(/```(?:xml)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }

  // Try to extract XML starting from <?xml or <qti-assessment-item
  const xmlMatch = text.match(/<\?xml[\s\S]*<\/qti-assessment-item>/);
  if (xmlMatch) {
    return xmlMatch[0].trim();
  }

  const qtiMatch = text.match(/<qti-assessment-item[\s\S]*<\/qti-assessment-item>/);
  if (qtiMatch) {
    return qtiMatch[0].trim();
  }

  // Return as-is if no patterns match
  return text.trim();
}

export const generateQtiItem = async (
  topic: string,
  interactionTypes?: string[],
  modelId: number = DEFAULT_MODEL_ID
): Promise<string> => {
  const systemPrompt = buildSystemPrompt(interactionTypes);
  const response = await generateText(modelId, `${systemPrompt}\n\nTopic: ${topic}`);
  return extractXmlFromResponse(response);
};

const interactionTypes = z.enum(['choice', 'inline-choice', 'text-entry', 'gap-match', 'match']);
export type InteractionType = z.infer<typeof interactionTypes>;

const quizResponse = z.object({
  topic: z.string().describe(`An atomic topic related to these questions. It should be specific and focused. The topic MUST be related to the specified area of interest. The topic MUST NOT be the same as the specified area of interest, it should be something smaller and more focused.`),
  questions: z.array(z.object({
    description: z.string().describe(`A single sentence describing a question to be asked about the topic. This may be the question text (eg. "What is the capital of France?") or a description of a question (Eg. "Gap-match words in a well known excerpt from Moby Dick."`),
    interactions: z.array(interactionTypes).min(1).describe('specify one or more QTIv3 interaction types this question should use')
  })).length(4)
});

export type QuizResponse = z.infer<typeof quizResponse>;

export const beginQuiz = (topic: string, modelId: number = DEFAULT_MODEL_ID) => {
  return generateJson(modelId, `Sketch out the structure of a quiz for the user. The user's specified interest is:
${topic}
`, quizResponse);
};

/** How a learner did on a question. Unscored: it has no scaled score to judge by (it sets no score or its maximum isn't known). */
export type QuestionResult = 'correct' | 'incorrect' | 'partial-credit' | 'unscored';

export const continueQuiz = (
  topic: string,
  history: {topic: string; questions: {description: string; result: QuestionResult | 'pending'}[]}[],
  modelId: number = DEFAULT_MODEL_ID
) => {
  const formattedHistory = history.slice(-3).map(quiz => `## ${quiz.topic}
${quiz.questions.map(q => `- ${q.result}: ${q.description}`)}
`);

  return generateJson(modelId, `The user's specified interest is:
${topic}

the user has completed these questions:
${formattedHistory}

Sketch out the structure of a quiz that will meet the user on their level based on their previous responses.
`, quizResponse);
};

export const scoreExternalResponse = async (
  modelId: number,
  itemXml: string,
  maxScore: number | null,
  responses: ResponseData
): Promise<{ score: number; comments: string }> => {

  const nonNegative = z.number().min(0);
  const scoringResultSchema = z.object({
    score: (maxScore === null ? nonNegative : nonNegative.max(maxScore)).describe('The score awarded based on the rubric'),
    comments: z.string().describe('Your justification for the given score, to be reviewed by human instructors (not visible to student)'),
  });

  const prompt = `You are scoring a student's response to an assessment item. The full QTI item XML (including any rubric) is below.

Item XML:
${itemXml}

Student's response:
${JSON.stringify(responses)}

${maxScore === null ? 'The item states no maximum score: use the scale its rubric gives.' : `Maximum score: ${maxScore}`}

Score the response according to the details in the item.`;

  return generateJson(modelId, prompt, scoringResultSchema);
};

export { DEFAULT_FAST_MODEL_ID };

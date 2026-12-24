import { MatchResult, replaceMatch } from '../internal';
import { InlineMDParser, InlineMDRule } from './type';

/**
 * Runs a single markdown rule on the provided text.
 *
 * @param text - The text to parse.
 * @param rule - The markdown rule to run.
 * @param parse - A function that run the parser on remaining parts.
 * @returns The text with the markdown rule applied or `undefined` if no match is found.
 */
export const runInlineRule = (
  text: string,
  rule: InlineMDRule,
  parse: InlineMDParser
): string | undefined => {
  const matchResult = rule.match(text);
  if (matchResult) {
    const content = rule.html(parse, matchResult);
    return replaceMatch(text, matchResult, content, (txt) => [parse(txt)]).join('');
  }
  return undefined;
};

/**
 * Finds the rule that matches first in the text. At the same place, the earlier rule wins.
 *
 * @param text - The text to search.
 * @param rules - The markdown rules, in order.
 * @returns The rule and its match or `undefined` if no rule matches.
 */
export const firstMatch = (
  text: string,
  rules: InlineMDRule[]
): [rule: InlineMDRule, match: MatchResult] | undefined => {
  let first: [InlineMDRule, MatchResult] | undefined;
  rules.forEach((rule) => {
    const match = rule.match(text);
    if (typeof match?.index !== 'number') return;
    if (!first || match.index < (first[1].index ?? 0)) first = [rule, match];
  });
  return first;
};

/**
 * Runs multiple rules at the same time to better handle nested rules.
 * Rules will be run in the order they appear.
 *
 * @param text - The text to parse.
 * @param rules - The markdown rules to run.
 * @param parse - A function that run the parser on remaining parts.
 * @returns The text with the markdown rules applied or `undefined` if no match is found.
 */
export const runInlineRules = (
  text: string,
  rules: InlineMDRule[],
  parse: InlineMDParser
): string | undefined => {
  const found = firstMatch(text, rules);
  if (!found) return undefined;
  const [rule, match] = found;
  return replaceMatch(text, match, rule.html(parse, match), (txt) => [parse(txt)]).join('');
};

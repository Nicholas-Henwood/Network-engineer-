import type { QuizItem } from '../schema';
import { act0Quiz } from './act-0';
import { act1Quiz } from './act-1';

/** Knowledge-check item bank. */
export const quizItems: QuizItem[] = [...act0Quiz, ...act1Quiz];

import type { QuizItem } from '../schema';
import { act0Quiz } from './act-0';
import { act2Quiz } from './act-2';
import { act3Quiz } from './act-3';
import { act1Quiz } from './act-1';

/** Knowledge-check item bank. */
export const quizItems: QuizItem[] = [...act0Quiz, ...act1Quiz, ...act2Quiz, ...act3Quiz];

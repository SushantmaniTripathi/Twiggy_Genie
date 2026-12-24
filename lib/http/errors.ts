import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { DomainError } from '@/lib/domain';

export function jsonError(error: unknown) {
  if (error instanceof DomainError) {
    return NextResponse.json({ error: error.toJSON() }, { status: error.httpStatus });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: 'Request validation failed.',
          next_action: 'Fix the invalid fields and retry.',
          issues: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      },
      { status: 400 },
    );
  }
  console.error('Unhandled API error:', error);
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unexpected server error.',
        next_action: 'Retry shortly.',
      },
    },
    { status: 500 },
  );
}

export function unauthorizedResponse(message = 'Authentication required.') {
  return NextResponse.json(
    {
      error: {
        code: 'UNAUTHORIZED',
        message,
        next_action: 'Sign in or pass a valid Authorization: Bearer token.',
      },
    },
    { status: 401 },
  );
}
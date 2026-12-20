import { BadRequestException } from '@nestjs/common';
import { RequireAtLeastOneFieldPipe } from './require-at-least-one-field.pipe';

describe('RequireAtLeastOneFieldPipe', () => {
  const pipe = new RequireAtLeastOneFieldPipe();

  it('rejects an empty body, a body with only undefined values, and a missing body', () => {
    expect(() => pipe.transform({})).toThrow(BadRequestException);
    expect(() => pipe.transform({ title: undefined })).toThrow(BadRequestException);
    expect(() => pipe.transform(undefined)).toThrow(BadRequestException);
  });

  it('accepts a body with at least one field', () => {
    const body = { title: 'New title' };
    expect(pipe.transform(body)).toBe(body);
  });
});

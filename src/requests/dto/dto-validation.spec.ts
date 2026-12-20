import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from '../../auth/dto/register.dto';
import { ListRequestsQueryDto } from './list-requests-query.dto';
import { CreateRequestDto } from './create-request.dto';
import { SubmitFeedbackDto } from './submit-feedback.dto';

async function errorsFor<T extends object>(dtoClass: new () => T, plain: object): Promise<string[]> {
  const instance = plainToInstance(dtoClass, plain);
  const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('DTO validation rules', () => {
  const validRequest = {
    title: 'Projector is broken', description: 'The projector in room 204 does not start at all.',
    categoryId: 3, building: 'Block A', room: '204', priority: 'HIGH',
  };

  it('accepts a valid create-request body', async () => {
    expect(await errorsFor(CreateRequestDto, validRequest)).toEqual([]);
  });

  it('trims text before measuring length and rejects whitespace-only values', async () => {
    expect((await errorsFor(CreateRequestDto, { ...validRequest, title: '   ab   ' })).join()).toMatch(/title/);
    expect((await errorsFor(CreateRequestDto, { ...validRequest, room: '     ' })).join()).toMatch(/room/);
    expect(await errorsFor(CreateRequestDto, { ...validRequest, title: '  Valid title here  ' })).toEqual([]);
  });

  it('rejects unknown fields', async () => {
    expect((await errorsFor(CreateRequestDto, { ...validRequest, status: 'CLOSED' })).join()).toMatch(/status should not exist/);
  });

  it('converts numeric query values and rejects fractions, malformed numbers and out-of-range values', async () => {
    const parsed = plainToInstance(ListRequestsQueryDto, { page: '2', limit: '50' });
    expect([parsed.page, parsed.limit]).toEqual([2, 50]);
    expect(await errorsFor(ListRequestsQueryDto, { page: '2', limit: '50' })).toEqual([]);

    for (const bad of [{ page: '0' }, { page: '1.5' }, { page: 'abc' }, { limit: '51' }, { limit: '0' }, { limit: '1e1' }, { categoryId: '-1' }]) {
      expect((await errorsFor(ListRequestsQueryDto, bad)).length).toBeGreaterThan(0);
    }
  });

  it('applies the default page=1 and limit=10', () => {
    const parsed = plainToInstance(ListRequestsQueryDto, {});
    expect([parsed.page, parsed.limit]).toEqual([1, 10]);
  });

  it('validates the password rules without trimming the password', async () => {
    const base = { fullName: 'Test User', email: 'Test@Example.com' };
    expect((await errorsFor(RegisterDto, { ...base, password: 'abcdefgh' })).join()).toMatch(/digit/);
    expect((await errorsFor(RegisterDto, { ...base, password: '12345678' })).join()).toMatch(/letter/);
    expect((await errorsFor(RegisterDto, { ...base, password: 'abc123' })).join()).toMatch(/between 8 and 72/);
    expect(await errorsFor(RegisterDto, { ...base, password: 'abcdef12' })).toEqual([]);
    expect(plainToInstance(RegisterDto, { ...base, password: '  abc12345  ' }).password).toBe('  abc12345  ');
    expect(plainToInstance(RegisterDto, { ...base, password: 'x' }).email).toBe('test@example.com');
  });

  it('validates feedback rating (integer 1-5) and comment length', async () => {
    expect(await errorsFor(SubmitFeedbackDto, { rating: 5, comment: 'Great' })).toEqual([]);
    for (const rating of [0, 6, 4.5, '5', null]) {
      expect((await errorsFor(SubmitFeedbackDto, { rating })).length).toBeGreaterThan(0);
    }
    expect((await errorsFor(SubmitFeedbackDto, { rating: 5, comment: 'x'.repeat(501) })).join()).toMatch(/500/);
  });
});

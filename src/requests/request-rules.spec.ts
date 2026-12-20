import { ConflictException } from '@nestjs/common';
import { RequestStatus } from '../common/enums/request-status.enum';
import { assertTransitionAllowed, isActiveStatus, isTransitionAllowed } from './request-rules';

describe('request rules', () => {
  const allowed: Array<[RequestStatus, RequestStatus]> = [
    [RequestStatus.OPEN, RequestStatus.ASSIGNED],
    [RequestStatus.OPEN, RequestStatus.CANCELLED],
    [RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS],
    [RequestStatus.IN_PROGRESS, RequestStatus.RESOLVED],
    [RequestStatus.RESOLVED, RequestStatus.CLOSED],
    [RequestStatus.RESOLVED, RequestStatus.OPEN],
  ];

  it.each(allowed)('allows %s -> %s', (from, to) => {
    expect(isTransitionAllowed(from, to)).toBe(true);
  });

  it('forbids every transition that is not listed (including all transitions out of CLOSED and CANCELLED)', () => {
    const statuses = Object.values(RequestStatus);
    for (const from of statuses) {
      for (const to of statuses) {
        const isListed = allowed.some(([allowedFrom, allowedTo]) => allowedFrom === from && allowedTo === to);
        expect(isTransitionAllowed(from, to)).toBe(isListed);
      }
    }
  });

  it('throws 409 Conflict for a forbidden transition', () => {
    expect(() => assertTransitionAllowed(RequestStatus.ASSIGNED, RequestStatus.RESOLVED)).toThrow(ConflictException);
  });

  it('treats every status except CLOSED and CANCELLED as active', () => {
    expect(isActiveStatus(RequestStatus.RESOLVED)).toBe(true);
    expect(isActiveStatus(RequestStatus.CLOSED)).toBe(false);
    expect(isActiveStatus(RequestStatus.CANCELLED)).toBe(false);
  });
});

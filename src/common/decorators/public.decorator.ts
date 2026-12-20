import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'fixflow:isPublic';

/** Marks a route as public, so JwtAuthGuard lets it through without a token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

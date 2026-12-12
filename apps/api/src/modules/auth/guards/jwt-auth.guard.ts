import {
  Injectable,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  RESUME_LOCKED_SESSION_KEY,
  RESUME_LOCKED_SESSION_REQUEST_FLAG,
} from '../decorators/resume-locked-session.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    /*
     * The ONE piece of route metadata the strategy needs and cannot read for itself: a passport
     * strategy receives the request, never the `ExecutionContext`. So the guard reads the marker
     * here and leaves the answer ON the request, where `JwtStrategy` picks it up.
     *
     * ⚠️ WRITTEN ONLY WHEN THE MARKER IS PRESENT, never as `false`. A property that is always
     * set invites a reader to believe a missing one means something; absent IS the normal case.
     */
    if (
      this.reflector.getAllAndOverride<boolean>(RESUME_LOCKED_SESSION_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      context.switchToHttp().getRequest<Record<string, unknown>>()[
        RESUME_LOCKED_SESSION_REQUEST_FLAG
      ] = true;
    }

    return super.canActivate(context);
  }

  // Preserves the specific CodedUnauthorizedException thrown from
  // JwtStrategy#validate (idle timeout / access-window expiry / revoked)
  // instead of collapsing every failure into a generic 401.
  handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser,
    info: unknown,
  ): TUser {
    if (err instanceof Error) throw err;
    if (err) throw new UnauthorizedException('Authentication failed');
    if (!user) {
      const message =
        info instanceof Error ? info.message : 'Authentication required';
      throw new UnauthorizedException(message);
    }
    return user;
  }
}

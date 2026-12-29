import type { FastifyRequest } from 'fastify';
import type { Role } from '@pizza-lab/shared';
import { AppError } from '../errors';

/** authenticate'dan keyin ishlatiladi. Admin hamma joyga kiradi. */
export const requireRole = (...roles: Role[]) => async (req: FastifyRequest) => {
  if (req.user.role !== 'admin' && !roles.includes(req.user.role)) throw new AppError(403, 'FORBIDDEN', 'Bu amal uchun ruxsatingiz yo‘q');
};

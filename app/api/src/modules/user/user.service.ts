import { UpdateMyDetailsInput } from '@org/zod';
import { prisma } from '@org/database';

const SAFE_USER_SELECT = {
  id: true,
  code: true,
  name: true,
  email: true,
  avatar: true,
  location: true,
  phoneNo: true,
  active: true,
  isOnboarded: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class UserService {
  static getDetails = async (userId: string) => {
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: SAFE_USER_SELECT,
    });

    if (!user) return null;
    return {
      ...user,
      username: user.name,
    };
  };
  static updateDetails = async (
    userId: string,
    input: UpdateMyDetailsInput,
  ) => {
    const updatedUser = await prisma.user.update({
      data: input,
      where: {
        id: userId,
      },
      select: SAFE_USER_SELECT,
    });
    return {
      ...updatedUser,
      username: updatedUser.name,
    };
  };
}

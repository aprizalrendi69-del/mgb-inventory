
import { prisma } from "@/lib/prisma";
import { getOutletActor } from "@/lib/outlet-access";

/**
 * Autentikasi khusus fitur Status.
 *
 * Menggunakan session ERP utama agar identitas pengguna
 * konsisten dengan Chat, Calls, Notifications, dan fitur ERP lainnya.
 *
 * Hanya pengguna aktif yang dapat mengakses fitur Status.
 */
export async function getStatusUser() {
  try {
    const actor = await getOutletActor();

    if (!actor || !actor.active) {
      return null;
    }

    const user = await prisma.user.findFirst({
      where: {
        id: actor.id,
        active: true,
      },
      select: {
        id: true,
        fullname: true,
        username: true,
        photo: true,
        role: true,
        outletId: true,
      },
    });

    if (!user) {
      return null;
    }

    return user;
  } catch (error) {
    console.error("STATUS_AUTH_ERROR:", error);
    return null;
  }
}

import { rawPrisma } from './tenant-prisma';
import { removeGateFixture } from './utils/gate-fixture';
void (async () => {
  const o = await rawPrisma.organization.findMany({ where: { NOT: { id: { startsWith: '00000000-' } } }, select: { id: true } });
  console.log('left:', o.map((x) => x.id).join(' '));
  await removeGateFixture(o.map((x) => x.id));
  await rawPrisma.$disconnect();
})();

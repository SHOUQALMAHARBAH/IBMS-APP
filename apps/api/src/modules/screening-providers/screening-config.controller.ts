import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ScreeningProviderRegistry } from './screening-provider.registry';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';

/**
 * Screening configuration and data health.
 *
 * ## Read-only, on purpose
 *
 * Provider settings — base URL, API key, thresholds — come from the
 * ENVIRONMENT, not from a database row an admin edits in a browser. Two
 * reasons, and the first is the important one:
 *
 *  * A credential that can be written through an HTTP endpoint can be read
 *    back through one, and every screen that edits a key eventually grows a
 *    "show" button. Keeping the key in the deployment's secret store means
 *    there is no code path that can return it at all.
 *  * Which provider screens the broker's customers is a deployment decision
 *    with a data-sharing basis behind it, not a runtime toggle.
 *
 * So this surface answers "what is configured, and is it working?" — which is
 * what an operator actually needs, and what makes NOT_CONFIGURED visible
 * instead of silent.
 */
@ApiTags('screening')
@Controller('screening/providers')
export class ScreeningConfigController {
  constructor(private readonly registry: ScreeningProviderRegistry) {}

  /**
   * Provider + dataset health (task §23).
   *
   * It carries what an office reads of the configuration in force: the thresholds, what is
   * missing, and whether identifiers leave the system. There was a second read that answered the
   * whole configuration (base address, tenant, time limits); no screen ever called it, and what
   * the compliance screen needed of it was put here instead. It is gone (module 8).
   *
   * Reports HEALTHY / DEGRADED / UNAVAILABLE / NOT_CONFIGURED, plus the
   * dataset version a screening decision would currently be made against.
   * A stale or empty dataset is DEGRADED/UNAVAILABLE and is not quietly
   * treated as current.
   */
  @RequirePermissions('sanctions.screen')
  @Get('health')
  async health() {
    const [health, config] = await Promise.all([
      this.registry.health(),
      Promise.resolve(this.registry.describe()),
    ]);
    return {
      ...health,
      thresholds: config.thresholds,
      missing: config.missing,
      thresholdProblems: config.thresholdProblems,
      sendIdentifiers: config.sendIdentifiers,
      /**
       * What this provider can and cannot answer, from the provider itself
       * (task §26). Replaces a hand-rolled coverage block that hard-coded
       * "built_in means no PEP" in the controller — the adapter is the only
       * thing that actually knows, and duplicating the judgement here is how
       * the two drift apart.
       */
      capabilities: health.capabilities,
      /** A flat convenience for the dashboard: is PEP screening genuinely
       * OPERATIONAL right now? Not "supported", not "configured". */
      pepOperational: health.capabilities.some(
        (c) => c.capability === 'PEP' && c.operational,
      ),
      sanctionsOperational: health.capabilities.some(
        (c) => c.capability === 'SANCTIONS' && c.operational,
      ),
    };
  }
}

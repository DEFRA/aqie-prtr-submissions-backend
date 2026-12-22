/**
 * The pollutants an operator can pick on "Which pollutant was released to
 * air?" (or water, or land) and "Which pollutant was transferred to
 * wastewater?" (GET /pollutants).
 */
import { createLogger } from '#/common/helpers/logging/logger.js'
import { POLLUTANT_TRANSFERS } from '#/schemas/pollutant-schema.js'

const logger = createLogger()

// Transfers to wastewater get the water list. The UX list's header is
// "RELEASES TO WATER / TRANSFERS TO WASTEWATER", but the v6.0 board (S28)
// still waits on policy to confirm it. If policy wants a different list, only
// the backend changes: the frontend already sends the section, not a medium.
const TRANSFERS_MEDIUM_CODE = 'WATER'

// The NRW extras (`isNrwOnly`) are only for facilities NRW regulates, as the
// UX list's header says.
const NRW = 'NRW'

const nameOrder = new Intl.Collator('en', { sensitivity: 'base' })

/**
 * Returns `[{ pollutantId, name, categoryDescription }]`, sorted by name: the
 * active pollutants for a report section, with the NRW extras when NRW
 * regulates the facility. `mediumCode` is the release's medium; transfers to
 * wastewater have none.
 */
export async function findOfferedPollutants(
  db,
  { nationalId, section, mediumCode }
) {
  const listMediumCode =
    section === POLLUTANT_TRANSFERS ? TRANSFERS_MEDIUM_CODE : mediumCode

  // The two reads don't depend on each other, so they run together.
  const [isNrwFacility, pollutants] = await Promise.all([
    isRegulatedByNrw(db, nationalId),
    db
      .collection('pollutants')
      .find(
        { isActive: true, mediumCodes: listMediumCode },
        { projection: { name: 1, categoryDescription: 1, isNrwOnly: 1 } }
      )
      .toArray()
  ])

  return pollutants
    .filter((pollutant) => isNrwFacility || !pollutant.isNrwOnly)
    .map(({ _id, name, categoryDescription }) => ({
      pollutantId: _id,
      name,
      categoryDescription
    }))
    .sort((a, b) => nameOrder.compare(a.name, b.name))
}

/**
 * The pollutant with this ID as `{ code, name, categoryCode }` when the list
 * above would offer it, and null when it wouldn't. The item calls use it, so
 * the same rules decide the list and what can be saved.
 */
export async function findOfferedPollutantById(
  db,
  { nationalId, section, mediumCode, pollutantId }
) {
  const pollutant = await db
    .collection('pollutants')
    .findOne(
      { _id: pollutantId, ...offeredFilter(section, mediumCode) },
      { projection: { code: 1, name: 1, categoryCode: 1, isNrwOnly: 1 } }
    )
  if (!pollutant) {
    return null
  }
  if (pollutant.isNrwOnly && !(await isRegulatedByNrw(db, nationalId))) {
    return null
  }
  return {
    code: pollutant.code,
    name: pollutant.name,
    categoryCode: pollutant.categoryCode
  }
}

// The active pollutants for the section's medium: the release's type, or
// water for transfers to wastewater.
function offeredFilter(section, mediumCode) {
  return {
    isActive: true,
    mediumCodes:
      section === POLLUTANT_TRANSFERS ? TRANSFERS_MEDIUM_CODE : mediumCode
  }
}

async function isRegulatedByNrw(db, nationalId) {
  const facility = await db
    .collection('facilities')
    .findOne(
      { nationalId },
      { projection: { _id: 0, 'competentAuthority.agency.acronym': 1 } }
    )
  if (!facility) {
    // A report is only opened for a facility in `facilities`, so this is a
    // data error. It's logged, and the list leaves out the NRW extras.
    logger.warn(
      `National ID ${nationalId} has a report but isn't in facilities, so the NRW extras aren't offered`
    )
    return false
  }
  return facility.competentAuthority?.agency?.acronym === NRW
}

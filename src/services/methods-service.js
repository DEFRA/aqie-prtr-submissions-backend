/**
 * The methods on the method pages (GET /methods).
 */
import { METHODS_NEEDING_DESIGNATION } from '#/schemas/method-schema.js'
/**
 * Returns `[{ methodTypeCode, displayName, acronym, isDesignationRequired }]`:
 * the active methods for one basis, sorted by acronym, as on the pages.
 */
export async function findMethods(db, { methodBasisCode }) {
  const methods = await db
    .collection('methods')
    .find(
      { methodBasisCode, isActive: true },
      { projection: { displayName: 1, acronym: 1 } }
    )
    .sort({ acronym: 1 })
    .toArray()
  return methods.map(({ _id, displayName, acronym }) => ({
    methodTypeCode: _id,
    displayName,
    acronym,
    isDesignationRequired: METHODS_NEEDING_DESIGNATION.includes(_id)
  }))
}

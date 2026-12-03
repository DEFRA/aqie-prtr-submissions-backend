/**
 * A facility, as the facilities collection holds it. The service sets _id, createdAt, createdBy, updatedAt and
 * updatedBy, so they aren't part of this shape.
 */

import Joi from 'joi'

export const FACILITY_STATUSES = [
  'functional',
  'disused',
  'decommissioned',
  'notRegulated',
  'pending'
]

const MAX_COORDINATE = 180
const NEGATIVE_MAX_COORDINATE = -180
const MIN_COORDINATE = 90
const NEGATIVE_MIN_COORDINATE = -90

export const FACILITY_DATA_SOURCES = ['ricardo-tsv', 'uk-registry', 'admin']

// The public register's ID: f- and 32 hex characters (D-80, D-101).
export const internalFacilityIdSchema = Joi.string().pattern(/^f-[0-9a-f]{32}$/)

export const nationalIdSchema = Joi.string().trim().min(1)

const nullableString = Joi.string().allow(null)
const nullableNumber = Joi.number().allow(null)

const parentCompanySchema = Joi.object({
  name: nullableString,
  url: nullableString,
  confidentialityReasonCode: nullableString
})

const addressSchema = Joi.object({
  streetName: nullableString, // New in D-98: nothing fills it yet.
  buildingNumber: nullableString.optional(),
  cityName: nullableString,
  postcode: nullableString,
  countyName: nullableString,
  countryName: nullableString
})

// GeoJSON: [longitude, latitude].
const locationSchema = Joi.object({
  type: Joi.string().valid('Point'),
  coordinates: Joi.array().ordered(
    Joi.number().min(NEGATIVE_MAX_COORDINATE).max(MAX_COORDINATE).required(),
    Joi.number().min(NEGATIVE_MIN_COORDINATE).max(MIN_COORDINATE).required()
  )
})

const competentAuthoritySchema = Joi.object({
  agency: Joi.object({ acronym: nullableString, name: nullableString }), // Zero or one authority (D-98).
  regulatoryAuthority: Joi.object({
    code: nullableString,
    name: nullableString
  })
})

const inspireMappingSchema = Joi.object({
  inspireId: Joi.string(),
  namespace: Joi.string(),
  euRegistryLocalId: Joi.string()
})

const euProductionHierarchySchema = Joi.object({
  namespace: Joi.string(),
  thematicId: nullableString,
  productionSiteLocalId: nullableString,
  productionFacilityLocalId: Joi.string(),
  productionInstallationLocalId: nullableString, // Ricardo's value, a read-only copy (F-10).
  statusType: nullableString,
  etsIdentifier: nullableString,
  eSPIRSIdentifier: nullableString
})

const permitSchema = Joi.object({
  authorisationId: nullableString,
  authorisationType: nullableString,
  startDate: nullableString,
  expiryDate: nullableString,
  supersededBy: nullableString,
  ricardoPermitId: nullableNumber
})

export const facilitySchema = Joi.object({
  internalFacilityId: internalFacilityIdSchema,
  nationalId: nationalIdSchema,
  historicalNationalIds: Joi.array().items(Joi.string()),
  facilityName: Joi.string().trim().min(1),
  status: Joi.string()
    .valid(...FACILITY_STATUSES)
    .allow(null),
  parentCompany: parentCompanySchema,
  address: addressSchema,
  location: locationSchema.allow(null),
  easting: nullableNumber,
  northing: nullableNumber,
  nutsRegionId: nullableString,
  nutsRegionName: nullableString,
  riverBasinDistrictCode: nullableString,
  riverBasinDistrictName: nullableString,
  naceCode: nullableString,
  mainEconomicActivityName: nullableString,
  mainPrtrActivityCode: nullableString,
  mainPrtrActivityName: nullableString,
  mainIppcActivityCode: nullableString,
  mainIppcActivityName: nullableString,
  competentAuthority: competentAuthoritySchema,
  inspireMapping: inspireMappingSchema.allow(null),
  euProductionHierarchy: euProductionHierarchySchema.allow(null),
  permits: Joi.array().items(permitSchema),
  contactTelephone: nullableString,
  confidentialityReasonCode: nullableString,
  dataSource: Joi.string().valid(...FACILITY_DATA_SOURCES),
  ricardoFacilityId: nullableNumber
}).prefs({ presence: 'required' })

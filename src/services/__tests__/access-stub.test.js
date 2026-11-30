import { readFileSync } from 'node:fs'

import { checkAccessWithStub } from '#/services/access-stub.js'

function nationalIdsFor(credential) {
  return checkAccessWithStub({ credential, reportingYear: 2025 }).nationalIds
}

describe('#checkAccessWithStub', () => {
  test.each([
    ['stub-one-facility', 1],
    ['stub-several-facilities', 8],
    ['stub-no-facilities', 0]
  ])('Should give %s %s facilities', (credential, count) => {
    expect(nationalIdsFor(credential)).toHaveLength(count)
  })

  test('Should use the test facilities, so all of them can be listed', () => {
    const testFacilities = JSON.parse(
      readFileSync(
        new URL('../../test-data/facilities.json', import.meta.url),
        'utf8'
      )
    )

    expect(nationalIdsFor('stub-several-facilities').sort()).toEqual(
      testFacilities.map(({ nationalId }) => nationalId).sort()
    )
  })

  test.each(['not-a-test-one', 'constructor'])(
    'Should answer 401 for "%s"',
    (credential) => {
      expect(() =>
        checkAccessWithStub({ credential, reportingYear: 2025 })
      ).toThrow(
        expect.objectContaining({
          output: expect.objectContaining({ statusCode: 401 })
        })
      )
    }
  )

  test('Should give a copy, so a caller cannot change the stub', () => {
    nationalIdsFor('stub-one-facility').push('E99_999')

    expect(nationalIdsFor('stub-one-facility')).toEqual(['E119_160'])
  })
})

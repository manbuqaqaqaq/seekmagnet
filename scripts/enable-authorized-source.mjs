import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(scriptDir, '..')
const sourceFile = path.join(rootDir, 'src', 'data', 'mockSources.ts')
const authDir = path.join(rootDir, 'authorizations')

const requiredFields = [
  'sourceId',
  'authorizationId',
  'authorizedBy',
  'authorizedContact',
  'validFrom',
  'validUntil',
  'allowedAccess',
  'endpointUrl',
  'takedownContact',
]

const sourceIdPattern = /id:\s*'([^']+)'/
const sourceNamePattern = /name:\s*'([^']+)'/
const homepagePattern = /homepageUrl:\s*'([^']+)'/
const compliancePattern = /complianceStatus:\s*'([^']+)'/

const escapeTsString = (value) => String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")

const todayIso = () => new Date().toISOString()

const readSourceText = async () => fs.readFile(sourceFile, 'utf8')

const parseSourceBlocks = (text) => {
  const arrayStart = text.indexOf('export const sourceProfiles')
  const bracketStart = text.indexOf('[', arrayStart)
  const blocks = []
  let depth = 0
  let blockStart = -1

  for (let index = bracketStart + 1; index < text.length; index += 1) {
    const char = text[index]

    if (char === '{') {
      if (depth === 0) {
        blockStart = index
      }
      depth += 1
    }

    if (char === '}') {
      depth -= 1
      if (depth === 0 && blockStart !== -1) {
        const blockEnd = index + 1
        const block = text.slice(blockStart, blockEnd)
        const id = block.match(sourceIdPattern)?.[1]
        const name = block.match(sourceNamePattern)?.[1]

        if (id && name) {
          blocks.push({
            block,
            end: blockEnd,
            homepageUrl: block.match(homepagePattern)?.[1],
            id,
            name,
            start: blockStart,
            status: block.match(compliancePattern)?.[1] ?? 'approved',
          })
        }

        blockStart = -1
      }
    }
  }

  return blocks
}

const listSources = (sources) => {
  console.log('Available registered sources:')
  for (const source of sources) {
    const marker =
      source.status === 'approved' ? 'approved' : source.status === 'deprecated' ? 'invalid' : 'needs review'
    console.log(`- ${source.id.padEnd(26)} ${source.name.padEnd(16)} ${marker}`)
    if (source.homepageUrl) {
      console.log(`  ${source.homepageUrl}`)
    }
  }
}

const resolveSource = (sources, input) => {
  const needle = input.trim().toLowerCase()

  return sources.find(
    (source) =>
      source.id.toLowerCase() === needle ||
      source.name.toLowerCase() === needle ||
      source.id.toLowerCase() === `external-${needle}`,
  )
}

const templateFor = (source) => ({
  sourceId: source.id,
  sourceName: source.name,
  sourceHomepage: source.homepageUrl ?? '',
  authorizationId: 'AUTH-YYYY-0001',
  authorizedBy: 'Legal entity or site operator name',
  authorizedContact: 'copyright-or-api-contact@example.com',
  validFrom: '2026-06-01',
  validUntil: '2027-06-01',
  allowedAccess: 'official-api-or-rss',
  endpointUrl: source.homepageUrl ? `${source.homepageUrl}/authorized-api-or-rss-endpoint` : '',
  allowedFields: ['title', 'sizeBytes', 'publishedAt', 'seeders', 'infoHash', 'magnetUri', 'sourceUrl'],
  cacheTtlHours: 24,
  rateLimit: '60/min',
  takedownContact: 'dmca-or-copyright@example.com',
  rightsWarranty: false,
  notes: 'Set rightsWarranty to true only after written authorization confirms this source may be indexed.',
})

const authPathFor = (source) => path.join(authDir, `${source.id}.json`)

const ensureTemplate = async (source) => {
  await fs.mkdir(authDir, { recursive: true })
  const authPath = authPathFor(source)

  try {
    await fs.access(authPath)
    return false
  } catch {
    await fs.writeFile(authPath, `${JSON.stringify(templateFor(source), null, 2)}\n`, 'utf8')
    return true
  }
}

const loadAuthorization = async (source) => {
  const authPath = authPathFor(source)
  const raw = await fs.readFile(authPath, 'utf8')
  return JSON.parse(raw)
}

const validateAuthorization = (source, authorization) => {
  const errors = []

  for (const field of requiredFields) {
    if (!authorization[field] || String(authorization[field]).includes('example.com')) {
      errors.push(`Missing or placeholder field: ${field}`)
    }
  }

  if (authorization.sourceId !== source.id) {
    errors.push(`sourceId must be ${source.id}`)
  }

  if (authorization.rightsWarranty !== true) {
    errors.push('rightsWarranty must be true after written authorization is confirmed')
  }

  if (!Array.isArray(authorization.allowedFields) || authorization.allowedFields.length === 0) {
    errors.push('allowedFields must be a non-empty array')
  }

  const validUntil = new Date(authorization.validUntil)
  if (Number.isNaN(validUntil.getTime())) {
    errors.push('validUntil must be a valid date')
  } else if (validUntil.getTime() < Date.now()) {
    errors.push('validUntil is already expired')
  }

  return errors
}

const replaceProperty = (block, key, valueLiteral) => {
  const pattern = new RegExp(`(\\n\\s*)${key}:\\s*[^,\\n]+,`)

  if (pattern.test(block)) {
    return block.replace(pattern, `$1${key}: ${valueLiteral},`)
  }

  return block.replace(/\n\s*}$/, `\n    ${key}: ${valueLiteral},\n  }`)
}

const approveBlock = (block, authorization) => {
  const legalScope = `已获授权：${authorization.authorizationId}，${authorization.allowedAccess}`
  const reviewNote = `授权方：${authorization.authorizedBy}；有效期：${authorization.validFrom} 至 ${authorization.validUntil}；接口：${authorization.endpointUrl}`

  let next = block
  next = replaceProperty(next, 'enabled', 'true')
  next = replaceProperty(next, 'health', "'online'")
  next = replaceProperty(next, 'healthScore', '80')
  next = replaceProperty(next, 'latencyMs', '600')
  next = replaceProperty(next, 'successRate', '0.9')
  next = replaceProperty(next, 'legalScope', `'${escapeTsString(legalScope)}'`)
  next = replaceProperty(next, 'endpointType', authorization.allowedAccess.includes('rss') ? "'rss'" : "'api'")
  next = replaceProperty(next, 'lastChecked', `'${todayIso()}'`)
  next = replaceProperty(next, 'complianceStatus', "'approved'")
  next = replaceProperty(next, 'reviewNote', `'${escapeTsString(reviewNote)}'`)

  return next
}

const approveSource = async (source) => {
  const createdTemplate = await ensureTemplate(source)
  const authPath = authPathFor(source)

  if (createdTemplate) {
    console.log(`Created authorization template: ${path.relative(rootDir, authPath)}`)
    process.exitCode = 2
    return
  }

  const authorization = await loadAuthorization(source)
  const errors = validateAuthorization(source, authorization)

  if (errors.length > 0) {
    console.error(`Authorization file is not ready: ${path.relative(rootDir, authPath)}`)
    for (const error of errors) {
      console.error(`- ${error}`)
    }
    process.exitCode = 1
    return
  }

  const text = await readSourceText()
  const blocks = parseSourceBlocks(text)
  const freshSource = blocks.find((item) => item.id === source.id)

  if (!freshSource) {
    console.error(`Source not found in sourceProfiles: ${source.id}`)
    process.exitCode = 1
    return
  }

  const nextBlock = approveBlock(freshSource.block, authorization)
  const nextText = `${text.slice(0, freshSource.start)}${nextBlock}${text.slice(freshSource.end)}`
  await fs.writeFile(sourceFile, nextText, 'utf8')

  console.log(`Approved and enabled: ${source.name} (${source.id})`)
  console.log(`Authorization: ${authorization.authorizationId}`)
  console.log('Note: this enables the source in configuration. Implement the authorized API/RSS adapter before expecting live results.')
}

const promptForSource = async (sources) => {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  })

  try {
    listSources(sources)
    console.log('')
    return await rl.question('Enter source id/name to approve, or "all" to process all authorization files: ')
  } finally {
    rl.close()
  }
}

const main = async () => {
  const text = await readSourceText()
  const sources = parseSourceBlocks(text).filter((source) => source.id.startsWith('external-'))
  const args = process.argv.slice(2)

  if (args.includes('--list')) {
    listSources(sources)
    return
  }

  if (args[0] === '--template' && args[1]) {
    const source = resolveSource(sources, args[1])
    if (!source) {
      console.error(`Unknown source: ${args[1]}`)
      process.exitCode = 1
      return
    }
    const created = await ensureTemplate(source)
    console.log(
      created
        ? `Created authorization template: ${path.relative(rootDir, authPathFor(source))}`
        : `Authorization template already exists: ${path.relative(rootDir, authPathFor(source))}`,
    )
    return
  }

  const requested = args[0] || (await promptForSource(sources))

  if (!requested.trim()) {
    console.error('No source selected.')
    process.exitCode = 1
    return
  }

  if (requested.trim().toLowerCase() === 'all') {
    await fs.mkdir(authDir, { recursive: true })
    const files = await fs.readdir(authDir)
    const ids = files.filter((file) => file.endsWith('.json')).map((file) => file.replace(/\.json$/, ''))
    const selected = ids.map((id) => sources.find((source) => source.id === id)).filter(Boolean)

    if (selected.length === 0) {
      console.error('No authorization JSON files found under authorizations/.')
      process.exitCode = 1
      return
    }

    for (const source of selected) {
      await approveSource(source)
      if (process.exitCode && process.exitCode !== 0) {
        return
      }
    }
    return
  }

  const source = resolveSource(sources, requested)
  if (!source) {
    console.error(`Unknown source: ${requested}`)
    process.exitCode = 1
    return
  }

  await approveSource(source)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

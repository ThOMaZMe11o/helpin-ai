const { build } = require('../package.json')

const storeIdentity = {
  identityName: process.env.HELPIN_STORE_IDENTITY_NAME?.trim(),
  publisher: process.env.HELPIN_STORE_PUBLISHER?.trim(),
  publisherDisplayName: process.env.HELPIN_STORE_PUBLISHER_DISPLAY_NAME?.trim()
}

if (Object.values(storeIdentity).some((value) => !value)) {
  throw new Error(
    'Configure HELPIN_STORE_IDENTITY_NAME, HELPIN_STORE_PUBLISHER e HELPIN_STORE_PUBLISHER_DISPLAY_NAME com os dados de Identidade do produto no Partner Center.'
  )
}

module.exports = {
  ...build,
  directories: { ...build.directories, output: 'dist/store' },
  win: { ...build.win, target: 'appx', signExecutable: false },
  appx: {
    ...storeIdentity,
    applicationId: 'HelpinAI',
    languages: ['pt-BR'],
    capabilities: ['internetClient', 'microphone'],
    backgroundColor: '#1b2036',
    artifactName: 'helpin.ai-store-${version}-${arch}.${ext}'
  }
}

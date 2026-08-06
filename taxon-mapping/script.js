(async function () {
    async function fetchJson (...args) {
        return fetch(...args).then(response => response.json())
    }

    const fetchJsonCached = (function () {
        const cache = {}
        return async function (url, init) {
            if (typeof url === 'string' && !init) {
                if (!cache.hasOwnProperty(url)) {
                    cache[url] = await fetchJson(url, init)
                }

                return cache[url]
            } else {
                return fetchJson(...args)
            }
        }
    })()

    const search = new URLSearchParams(window.location.search)
    const name = search.get('name')

    if (!name) {
        return
    }

    document.getElementById('form-name').value = name

    const dataSources = [13, 11, 207, 2] // COL XR, GBIF, Wikidata, Wikispecies
    const url = `https://verifier.globalnames.org/api/v1/verifications/${name}?data_sources=${dataSources.join('|')}&all_matches=true`
    const { names: [{ results }] } = await fetchJson(url)

    console.log(results)

    const matches = {}
    for (const match of results) {
        if (match.dataSourceId === 2) {
            match.outlink = `https://species.wikimedia.org/wiki/${match.matchedCanonicalSimple}`
        } else if (match.dataSourceId === 11) {
            match.outlink = match.outlink.replace('https://gbif.org', 'https://old.gbif.org')
        }

        const $container = document.createElement('div')
        $container.setAttribute('style', 'display: flex; gap: 0.5em; margin-bottom: 0.5em;')

        const matchId = `${match.dataSourceId}-${match.recordId}`
        matches[matchId] = match

        const $input = document.createElement('input')
        $input.setAttribute('id', `results-${matchId}`)
        $input.setAttribute('name', `mapping-${match.dataSourceId}`)
        $input.setAttribute('type', 'radio')
        $input.setAttribute('value', match.recordId)

        const $div = document.createElement('div')

        const $label = document.createElement('label')
        $label.setAttribute('for', `results-${matchId}`)
        $label.textContent = match.matchedName

        $div.append($label)

        if (match.outlink) {
            const $a = document.createElement('a')
            $a.setAttribute('href', match.outlink)
            $a.textContent = `[${match.recordId}]`
            $div.append(' ', $a)
        }

        if (match.classificationPath) {
            const $span = document.createElement('span')
            $span.setAttribute('style', 'color: grey;')
            $span.textContent = `[${match.classificationPath.replace(/\|/g, ' | ')}]`
            $div.append(document.createElement('br'), ' ', $span)
        }

        $container.append($input, $div)

        document.getElementById(`results-${match.dataSourceId}`).append($container)
    }

    for (const $fieldset of document.querySelectorAll('fieldset[id^=results]')) {
        const $inputs = $fieldset.querySelectorAll('input')
        if ($inputs.length) {
            $inputs[0].setAttribute('checked', 'true')

            const $container = document.createElement('div')
            $container.setAttribute('style', 'display: flex; gap: 0.5em; margin-bottom: 0.5em;')

            const dataSourceId = $fieldset.id.split('-')[1]

            const $input = document.createElement('input')
            $input.setAttribute('id', `results-${dataSourceId}-none`)
            $input.setAttribute('name', `mapping-${dataSourceId}`)
            $input.setAttribute('type', 'radio')
            $input.setAttribute('value', `none`)

            const $div = document.createElement('div')
            const $label = document.createElement('label')
            $label.setAttribute('for', `results-${dataSourceId}-none`)
            $label.textContent = 'None'
            $div.append($label)

            $container.append($input, $label)

            $fieldset.append($container)
        }
    }

    function hasMapping (dataSource, formData) {
        return formData.has(`mapping-${dataSource}`) && formData.get(`mapping-${dataSource}`) !== 'none'
    }

    function getMatch (dataSource, formData) {
        const id = formData.get(`mapping-${dataSource}`)
        return matches[`${dataSource}-${id}`]
    }

    function getClassification (match) {
        return match.classificationIds.split('|').slice(0, -1).join('; ')
    }

    async function getMappings () {
        const data = new FormData(document.getElementById('form-select'))
        const mappings = {
            qid: null,
            rank: null,
            col: null,
            accepted_col: null,
            children_col: null,
            ancestors_col: null,
            gbif: null,
            children_gbif: null,
            ancestors_gbif: null
        }

        if (hasMapping(13, data)) {
            const match = getMatch(13, data)
            mappings.col = match.recordId.split('|')[0]
            mappings.accepted_col = match.currentRecordId
            mappings.ancestors_col = getClassification(match)

            if (!mappings.rank) { mappings.rank = match.classificationRanks.split('|').pop() }
        }

        if (hasMapping(11, data)) {
            const match = getMatch(11, data)
            mappings.gbif = match.recordId
            if (match.currentRecordId !== match.recordId) {
                mappings.children_gbif = match.currentRecordId
            }
            mappings.ancestors_gbif = getClassification(match)

            if (!mappings.rank) { mappings.rank = match.classificationRanks.split('|').pop() }
        }

        if (hasMapping(207, data)) {
            mappings.qid = data.get(`mapping-207`)
        } else if (hasMapping(2, data)) {
            const name = getMatch(2, data).matchedCanonicalSimple.replace(/ /g, '_')
            const query = `SELECT*WHERE{<https://species.wikimedia.org/wiki/${encodeURIComponent(name)}>schema:about?id}`
            const response = await fetchJsonCached(`https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}&format=json`)
            if (response.results.bindings.length) {
                mappings.qid = response.results.bindings[0].id.value.split('/').pop()
            }
        }

        if (mappings.accepted_col === mappings.col) {
            mappings.accepted_col = null
        }

        return Object.values(mappings).map(value => value ?? '')
    }

    async function showMappings () {
        const mappings = await getMappings()
        const children = document.getElementById('output').children
        for (let i = 0; i < mappings.length; i++) {
            children.item(i).textContent = mappings[i]
        }
    }

    document.getElementById('form-select').addEventListener('change', function (event) {
        if (event.target.name.startsWith('mapping-')) {
            showMappings()
        }
    })

    document.getElementById('output-copy').addEventListener('click', function () {
        const row = [...document.getElementById('output').children]
        navigator.clipboard.writeText(row.map(cell => cell.textContent).join('\t'))
    })

    showMappings()
})()

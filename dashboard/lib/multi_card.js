var MultiCard = (function() {

    var CARD_WIDTH = 560;
    var CARD_HEIGHT = 380;
    var CARD_MARGIN = 16;

    function getDefaultCards() {
        return [
            {id: 'card-timeseries', type: 'timeseries', title: 'Time Series'},
            {id: 'card-histogram', type: 'histogram', title: 'Histogram'},
            {id: 'card-table', type: 'table', title: 'Data Table'},
            {id: 'card-trendplot', type: 'trendplot', title: 'Trend Plot'}
        ];
    }

    function buildLayout(containerId, cards) {
        var container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = '';
        container.style.display = 'flex';
        container.style.flexWrap = 'wrap';
        container.style.gap = CARD_MARGIN + 'px';

        for (var i = 0; i < cards.length; i++) {
            var cardDef = cards[i];
            var card = document.createElement('div');
            card.className = 'card';
            card.id = cardDef.id;
            card.style.flex = '1 1 ' + CARD_WIDTH + 'px';
            card.style.minWidth = CARD_WIDTH + 'px';
            card.style.minHeight = CARD_HEIGHT + 'px';
            card.style.border = '1px solid #ccc';
            card.style.borderRadius = '4px';
            card.style.padding = '8px';
            card.style.background = '#fafafa';
            card.style.boxSizing = 'border-box';

            var header = document.createElement('div');
            header.className = 'card-header';
            header.style.fontWeight = 'bold';
            header.style.marginBottom = '4px';
            header.style.borderBottom = '1px solid #ddd';
            header.style.paddingBottom = '4px';
            header.textContent = cardDef.title || cardDef.type;
            card.appendChild(header);

            var body = document.createElement('div');
            body.className = 'card-body';
            body.id = cardDef.id + '-body';
            card.appendChild(body);

            container.appendChild(card);
        }
    }

    function renderCard(loadResult, cardDef, options) {
        if (!loadResult || !loadResult.ok || !loadResult.source) return;
        var source = loadResult.source;
        var rows = source.data || source.rows || [];
        var fields = source.fields || [];
        var bodyId = cardDef.id + '-body';

        var vizType = cardDef.type;
        var cardOpts = options || {};
        var timestampField = cardOpts.timestampField || fields[0];
        var dataFields = cardOpts.dataFields || fields.slice(1, 2);
        var tsFormat = cardOpts.tsFormat || 'seconds';
        var settings = {width: null, height: null, xAxisLabel: 'Value', yAxisLabel: 'Value'};

        switch (vizType) {
            case 'histogram':
                var histData = [];
                var histField = dataFields[0] || fields[0];
                for (var i = 0; i < rows.length; i++) histData.push(rows[i][histField]);
                var binSize = cardOpts.binSize || 10;
                var domain = {
                    min: cardOpts.minBin != null ? cardOpts.minBin : 0,
                    max: cardOpts.maxBin != null ? cardOpts.maxBin : 10
                };
                renderGenericHistogram(bodyId, histData, domain, binSize);
                break;
            case 'table':
                renderGenericTable(bodyId, rows, dataFields);
                break;
            case 'trendplot':
                var xField = cardOpts.xField || timestampField;
                var yField = dataFields[0] || fields[1] || fields[0];
                renderGenericTrendplot(bodyId, rows, xField, [yField], settings);
                break;
            case 'timeseries':
            default:
                renderGenericTimeseries(bodyId, rows, timestampField, dataFields, tsFormat, settings);
        }
    }

    function renderAll(loadResult, cards, options) {
        if (!loadResult || !loadResult.ok) {
            var container = document.getElementById(options && options.containerId ? options.containerId : 'multi-card-container');
            if (container) {
                container.innerHTML = '<div style="color:red;padding:16px;">' +
                    'Failed to load data source: ' + (loadResult && loadResult.error ? loadResult.error : 'unknown') +
                    '</div>';
            }
            return;
        }
        for (var i = 0; i < cards.length; i++) {
            renderCard(loadResult, cards[i], options);
        }
    }

    return {
        getDefaultCards: getDefaultCards,
        buildLayout: buildLayout,
        renderCard: renderCard,
        renderAll: renderAll
    };
})();

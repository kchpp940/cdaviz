var CsvProfile = (function() {
    var profileCache = {};
    var currentProfile = null;

    function loadProfile(filename, callback) {
        if(profileCache[filename]) {
            currentProfile = profileCache[filename];
            callback(null, currentProfile);
            return;
        }
        var profileUrl = getBaseUrl() + "/api/csv/" + filename + "/profile";
        d3.json(profileUrl, function(error, profile) {
            if(error) {
                callback(error);
                return;
            }
            profileCache[filename] = profile;
            currentProfile = profile;
            callback(null, profile);
        });
    }

    function invalidateCache(filename) {
        delete profileCache[filename];
        if(currentProfile && currentProfile.filename === filename) {
            currentProfile = null;
        }
    }

    function getCurrentProfile() {
        return currentProfile;
    }

    function getColumn(name) {
        if(!currentProfile) return null;
        return currentProfile.columns.find(function(c) { return c.name === name; });
    }

    function getRecommendation(fieldName, vizType, fieldRole) {
        if(!currentProfile || !currentProfile.recommendations) return null;
        var vizRecs = currentProfile.recommendations[vizType];
        if(!vizRecs) return null;
        var fieldRecs = vizRecs[fieldName];
        if(!fieldRecs) return null;
        return fieldRecs[fieldRole] || fieldRecs.dataField || null;
    }

    function sanitizeFieldId(name) {
        return name.replace(/[^a-zA-Z0-9_-]/g, '_');
    }

    function escapeHtml(text) {
        var div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function formatFileSize(bytes) {
        if(!bytes) return '0 B';
        if(bytes < 1024) return bytes + ' B';
        if(bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function formatDate(isoString) {
        var d = new Date(isoString);
        return d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
    }

    function renderProfile(container, profile) {
        var html = '';
        html += '<div class="profile-summary">';
        html += '<div><strong>File:</strong> ' + escapeHtml(profile.filename) + '</div>';
        html += '<div><strong>Rows:</strong> ' + profile.totalRows.toLocaleString() + '</div>';
        html += '<div><strong>Columns:</strong> ' + profile.totalColumns + '</div>';
        html += '<div><strong>Size:</strong> ' + formatFileSize(profile.fileSize) + '</div>';
        html += '</div>';
        profile.columns.forEach(function(col) {
            html += renderFieldCard(col);
        });
        container.innerHTML = html;
    }

    function renderFieldCard(col) {
        var typeClass = 'type-' + col.dataType;
        var missingPercent = parseFloat(col.missingPercentage);
        var missingClass = missingPercent < 10 ? 'low' : (missingPercent < 30 ? 'medium' : '');
        var html = '<div class="field-card" data-field="' + escapeHtml(col.name) + '">';
        html += '<div class="field-header">';
        html += '<span class="field-name">' + escapeHtml(col.name);
        html += ' <span class="field-type-badge ' + typeClass + '">' + col.dataType + '</span>';
        html += '</span>';
        html += '</div>';
        html += '<div class="field-stats">';
        html += '<div>Missing: ' + col.missingCount + ' (' + col.missingPercentage + '%)';
        html += ' <span class="missing-bar"><span class="missing-bar-fill ' + missingClass + '" style="width:' + missingPercent + '%"></span></span>';
        html += '</div>';
        html += '<div>Unique: ' + col.uniqueCount + ' (' + col.uniquePercentage + '%)</div>';
        if(col.dataType === 'numeric' && col.min !== undefined) {
            html += '<div>Range: [' + col.min + ', ' + col.max + ']</div>';
            html += '<div>Mean: ' + col.mean + '</div>';
        }
        if(col.dataType === 'date' && col.minDate) {
            html += '<div>Date Range: ' + formatDate(col.minDate) + ' ~ ' + formatDate(col.maxDate) + '</div>';
        }
        html += '</div>';
        if(col.sampleValues && col.sampleValues.length > 0) {
            html += '<div class="field-samples">Examples: ';
            col.sampleValues.slice(0, 3).forEach(function(v) {
                html += '<code>' + escapeHtml(String(v).substring(0, 30)) + '</code> ';
            });
            html += '</div>';
        }
        html += '<div id="rec-' + sanitizeFieldId(col.name) + '"></div>';
        html += '</div>';
        return html;
    }

    function updateRecommendations(vizType) {
        if(!currentProfile) return;
        currentProfile.columns.forEach(function(col) {
            var recEl = document.getElementById('rec-' + sanitizeFieldId(col.name));
            if(!recEl) return;
            var rec = getRecommendation(col.name, vizType, 'dataField');
            if(rec) {
                recEl.className = 'recommendation ' + rec.type;
                recEl.textContent = rec.text;
            } else {
                recEl.className = '';
                recEl.textContent = '';
            }
        });
    }

    function updateSelectorsHighlight(paramSelector, tsSelector, vizType) {
        if(!currentProfile) return;
        function highlightOptions(selectEl, role) {
            for(var i = 0; i < selectEl.options.length; i++) {
                var opt = selectEl.options[i];
                if(opt.value === 'default-opt') continue;
                opt.style.color = '';
                opt.style.fontWeight = '';
                var rec = getRecommendation(opt.value, vizType, role);
                if(rec) {
                    if(rec.type === 'good') {
                        opt.style.color = '#2e7d32';
                        opt.style.fontWeight = 'bold';
                    } else if(rec.type === 'bad') {
                        opt.style.color = '#c62828';
                    }
                }
            }
        }
        highlightOptions(paramSelector, 'dataField');
        highlightOptions(tsSelector, 'tsField');
    }

    function checkRenderWarnings(selectedFields, vizType) {
        if(!currentProfile) return [];
        var warnings = [];
        selectedFields.forEach(function(field) {
            var rec = getRecommendation(field, vizType, 'dataField');
            if(rec && rec.type === 'bad') {
                warnings.push('"' + field + '": ' + rec.text);
            }
        });
        return warnings;
    }

    return {
        loadProfile: loadProfile,
        invalidateCache: invalidateCache,
        getCurrentProfile: getCurrentProfile,
        getColumn: getColumn,
        getRecommendation: getRecommendation,
        renderProfile: renderProfile,
        updateRecommendations: updateRecommendations,
        updateSelectorsHighlight: updateSelectorsHighlight,
        checkRenderWarnings: checkRenderWarnings
    };
})();

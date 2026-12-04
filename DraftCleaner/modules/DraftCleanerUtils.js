export class SyntaxHighlightProtectionError extends Error {}

/** Utility methods used by DraftCleaner. */
export class DraftCleanerUtils {
	maskSyntaxHighlightBlocks( wikicode ) {
		const protectedBlocks = [];
		let markerPrefix = '\uE000';
		while ( wikicode.includes( markerPrefix ) ) {
			markerPrefix += '\uE000';
		}
		const openingTag = /<!--[\s\S]*?(?:-->|$)|<(?:nowiki|source|math)\b(?:[^>"']|"[^"]*"|'[^']*')*\/\s*>|<(nowiki|source|math)\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?(?:<\/\1\s*>|$)|<syntaxhighlight\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
		const closingTag = /<\/syntaxhighlight\s*>/gi;
		let match;
		let position = 0;
		let maskedWikicode = '';
		while ( ( match = openingTag.exec( wikicode ) ) ) {
			if ( !/^<syntaxhighlight\b/i.test( match[ 0 ] ) ) {
				continue;
			}
			let end = openingTag.lastIndex;
			if ( !/\/\s*>$/.test( match[ 0 ] ) ) {
				closingTag.lastIndex = end;
				const closingMatch = closingTag.exec( wikicode );
				if ( !closingMatch ) {
					throw new SyntaxHighlightProtectionError( 'Unclosed syntaxhighlight tag' );
				}
				end = closingTag.lastIndex;
			}
			const marker = markerPrefix + protectedBlocks.length + '\uE001';
			protectedBlocks.push( { marker, text: wikicode.slice( match.index, end ) } );
			maskedWikicode += wikicode.slice( position, match.index ) + marker;
			position = end;
			openingTag.lastIndex = end;
		}
		return { wikicode: maskedWikicode + wikicode.slice( position ), protectedBlocks };
	}

	unmaskSyntaxHighlightBlocks( wikicode, protectedBlocks ) {
		let previousMarkerPosition = -1;
		for ( const block of protectedBlocks ) {
			const markerPosition = wikicode.indexOf( block.marker );
			if ( markerPosition <= previousMarkerPosition || wikicode.includes( block.marker, markerPosition + 1 ) ) {
				throw new SyntaxHighlightProtectionError( 'Unable to preserve syntaxhighlight blocks' );
			}
			previousMarkerPosition = markerPosition;
		}
		for ( const block of protectedBlocks ) {
			wikicode = wikicode.replace( block.marker, () => block.text );
		}
		return wikicode;
	}

	/**
	 * Does a replace, but specifies areas of the file that should NOT be replaced. Those areas are specified by providing an openingTag and a closingTag, and those areas are marked as off limits.
	 */
	surgicalReplaceOutsideTags( regex, replacement, haystack, openingTags, closingTags ) {
		const allTags = [ ...openingTags, ...closingTags ];
		const parts = this.splitStringUsingMultiplePatterns( haystack, allTags );
		const resultArray = [];
		for ( let part of parts ) {
			let openingTagMatch = false;
			for ( const tag of openingTags ) {
				if ( part.startsWith( tag ) ) {
					openingTagMatch = true;
					break;
				}
			}
			if ( !openingTagMatch ) {
				part = part.replace( regex, replacement );
			}
			resultArray.push( part );
		}
		return resultArray.join( '' );
	}

	/**
	 * Does a replace, but specifies areas of the file that SHOULD be replaced, then skips the rest of the file. The area that should be replaced is specified by providing an openingTag and a closingTag.
	 */
	surgicalReplaceInsideTags( regex, replacement, haystack, openingTags, closingTags ) {
		const allTags = [ ...openingTags, ...closingTags ];
		const parts = this.splitStringUsingMultiplePatterns( haystack, allTags );
		const resultArray = [];
		for ( let part of parts ) {
			for ( const tag of openingTags ) {
				if ( part.startsWith( tag ) ) {
					part = part.replace( regex, replacement );
				}
			}
			resultArray.push( part );
		}
		return resultArray.join( '' );
	}

	/**
	 * Also keeps the pattern in the result, unlike string.prototype.split. Algorithm isn't perfect, will fail with this pattern: <ref>Test/>Test</ref>. But should be good enough for DraftCleaner stuff.
	 *
	 * @param {string} string
	 * @param {string[]} patterns
	 * @return {string[]}
	 */
	splitStringUsingMultiplePatterns( string, patterns ) {
		const length = string.length;
		const result = [];
		let positionOfLastMatch = 0;
		for ( let i = 0; i < length; i++ ) {
			const lookAhead = string.slice( i ); // the rest of the string after current position
			let patternMatch = false;
			for ( const pattern of patterns ) {
				if ( lookAhead.startsWith( pattern ) ) {
					patternMatch = true;
					break;
				}
			}
			if ( patternMatch ) {
				const chunk = string.slice( positionOfLastMatch, i );
				// if blank (happens if i=0 matches), continue instead of putting an empty "" into the array
				if ( !chunk ) {
					continue;
				}
				result.push( chunk );
				positionOfLastMatch = i;
			}
		}
		// Don't forget the last chunk.
		result.push( string.slice( positionOfLastMatch ) );
		return result;
	}

	findFooterStart( wikicode ) {
		const lines = wikicode.split( '\n' );
		const wikilinks = [
			/\[\[:?Category:[^\]]*\]\]/
		];
		const templates = [
			/AfC[ _]+submission/,
			/Drafts[ _]+moved[ _]+from[ _]+mainspace/,
			/Uncategorized/,
			/Authority[ _]+control/,
			/DEFAULTSORT\s*:[^{}|]*/,
			/(?:[^{}|]*[-_ ])?stub/
		];
		const footerLine = new RegExp(
			'^(?:\\{\\{(?:' + templates.map( ( template ) => template.source ).join( '|' ) +
			')\\s*(?:\\|[^{}]*)?\\}\\}|' + wikilinks.map( ( wikilink ) => wikilink.source ).join( '|' ) +
			')(?:\\s*<!--.*?-->)*$',
			'i'
		);
		let offset = wikicode.length;
		let footerStart = -1;
		for ( let i = lines.length - 1; i >= 0; i-- ) {
			const line = lines[ i ];
			const start = offset - line.length;
			if ( line.trim() ) {
				if ( !footerLine.test( line.trim() ) ) {
					break;
				}
				footerStart = start;
			}
			offset = start - 1;
		}
		return footerStart;
	}

	/**
	 * Find template parameter value ranges, including numbered variants such as image2 for image.
	 * Names are matched case-insensitively; whitespace before a number is also allowed.
	 * Ranges can overlap when matching parameters occur inside other matching parameters.
	 *
	 * @param {string} wikicode
	 * @param {string[]} parameterNames Unnumbered parameter names to find
	 * @return {number[][]} Start and exclusive end offsets for each value
	 */
	findTemplateParameterRanges( wikicode, parameterNames ) {
		const ranges = [];
		if ( !parameterNames.length ) {
			return ranges;
		}
		const parameterPattern = new RegExp(
			'^\\|\\s*(?:' + parameterNames.map( ( name ) => this.escapeRegEx( name ) ).join( '|' ) + ')\\s*\\d*\\s*=',
			'i'
		);
		const stack = [];
		const tokens = /<!--[\s\S]*?(?:-->|$)|<nowiki\b[^>]*\/\s*>|<nowiki\b[^>]*>[\s\S]*?(?:<\/nowiki\s*>|$)|{{{|}}}|{{|}}|\[\[|\]\]|\|/gi;
		let match;
		while ( ( match = tokens.exec( wikicode ) ) ) {
			let token = match[ 0 ];
			const current = stack[ stack.length - 1 ];
			if ( token === '}}}' && current && current.type !== 'argument' ) {
				token = '}}';
				tokens.lastIndex--;
			}
			if ( token === '{{' || token === '{{{' || token === '[[' ) {
				let type = 'template';
				if ( token === '[[' ) {
					type = 'link';
				} else if ( token === '{{{' ) {
					type = 'argument';
				}
				stack.push( { type } );
			} else if ( current && ( token === '|' || token === '}}' && current.type === 'template' ) ) {
				if ( current.parameterStart !== undefined ) {
					ranges.push( [ current.parameterStart, match.index ] );
					delete current.parameterStart;
				}
				if ( token === '|' && current.type === 'template' ) {
					const parameter = parameterPattern.exec( wikicode.slice( match.index ) );
					if ( parameter ) {
						current.parameterStart = match.index + parameter[ 0 ].length;
					}
				}
				if ( token === '}}' ) {
					stack.pop();
				}
			} else if ( current && ( token === ']]' && current.type === 'link' || token === '}}}' && current.type === 'argument' ) ) {
				stack.pop();
			}
		}
		for ( const frame of stack ) {
			if ( frame.parameterStart !== undefined ) {
				ranges.push( [ frame.parameterStart, wikicode.length ] );
			}
		}
		return ranges;
	}

	isUpperCase( str ) {
		return str === str.toUpperCase();
	}

	toSentenceCase( string ) {
		return string.charAt( 0 ).toUpperCase() + string.slice( 1 ).toLowerCase();
	}

	replaceAll( haystack, needle, replacement ) {
		const regex = new RegExp( this.escapeRegEx( needle ), 'g' );
		haystack = haystack.replace( regex, replacement );
		return haystack;
	}

	escapeRegEx( string ) {
		return string.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ); // $& means the whole matched string
	}
}

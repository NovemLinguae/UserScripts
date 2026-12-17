export class UnblockReviewWikitext {
	constructor() {
		this.SIGNATURE = '~~~~';
	}

	/**
	 * Process the accept or decline of an unblock request.
	 *
	 * @param {string} wikitext - The wikitext of the page.
	 * @param {string} acceptDeclineReason - The reason for accepting or declining the unblock request.
	 * @param {string} DEFAULT_DECLINE_REASON - The default reason for declining the unblock request.
	 * @param {string} acceptOrDecline - Either "accept" or "decline".
	 * @param {{index: number, count: number}} targetRequestPosition - The clicked request's position in the rendered page.
	 *   index is its zero-based position among open requests; count is the total number of open requests in the HTML,
	 *   checked against the number in the wikitext before editing.
	 * @return {string} wikitext
	 */
	processAcceptOrDecline( wikitext, acceptDeclineReason, DEFAULT_DECLINE_REASON, acceptOrDecline, targetRequestPosition ) {
		const range = this.getPositionedOpenRequestRange( wikitext, targetRequestPosition );
		const template = wikitext.slice( range.start, range.end );
		const opening = template.match( /^(\{\{\s*)(unblock(?:[\s_-]+[A-Za-z0-9_-]+)*)(\s*)(?=\||\}\})/i );
		if ( !opening ) {
			throw new Error( 'Unable to identify the selected unblock template.' );
		}
		const parameters = template.slice( opening[ 0 ].length, -2 );
		const parameterParts = this.getUnblockParameterParts( parameters );
		const name = opening[ 2 ].replace( /[_-]+/g, ' ' ).replace( /\s+/g, ' ' ).toLowerCase();
		if ( ![ 'unblock', 'unblock un', 'unblock spamun' ].includes( name ) ) {
			throw new Error( 'Reviewing this unblock template is not supported. Refusing to edit.' );
		}
		if ( parameterParts.some( ( part ) => part.named && /\{\{|\[\[|<!--|<nowiki\b/i.test( part.key ) ) ) {
			throw new Error( 'The selected request has a dynamic parameter name. Refusing to edit.' );
		}
		if ( parameterParts.some( ( part ) => part.key === 'accept' || part.key === 'decline' ) ) {
			throw new Error( 'The selected request already contains an accept or decline parameter. Refusing to edit.' );
		}
		const keys = parameterParts.map( ( part ) => part.key );
		if ( keys.includes( name === 'unblock' ? '2' : '3' ) ||
			( name === 'unblock un' && keys.includes( '2' ) && keys.includes( 'reason' ) ) ||
			( name === 'unblock spamun' && ( keys.includes( 'user' ) || keys.includes( 'reason' ) ) ) ) {
			throw new Error( 'The selected request has parameters that conflict with the reviewed template. Refusing to edit.' );
		}

		if ( !acceptDeclineReason.trim() && acceptOrDecline === 'decline' ) {
			acceptDeclineReason = DEFAULT_DECLINE_REASON;
		}
		// The decline reason is also the form default for accept, so clear it in that case.
		if ( acceptOrDecline === 'accept' && acceptDeclineReason === DEFAULT_DECLINE_REASON ) {
			acceptDeclineReason = '';
		}
		if ( acceptDeclineReason && !this.hasSignature( acceptDeclineReason ) ) {
			acceptDeclineReason += ' ' + this.SIGNATURE;
		} else if ( !acceptDeclineReason ) {
			acceptDeclineReason = this.SIGNATURE;
		}
		acceptDeclineReason = this.escapeUnbalancedTemplateBraces( acceptDeclineReason );
		if ( acceptDeclineReason.includes( '|' ) ) {
			const responseParts = this.getUnblockParameterParts( '|' + acceptDeclineReason );
			acceptDeclineReason = responseParts.map( ( part, index ) => (
				( index === 0 ? '' : '{{!}}' ) + part.raw.slice( 1 )
			) ).join( '' );
		}

		const replacement = opening[ 1 ] + opening[ 2 ] + ' reviewed' + opening[ 3 ] +
			'|' + acceptOrDecline + '=' + acceptDeclineReason + parameters + '}}';
		const before = wikitext.slice( 0, range.start ).replace( /(^|\n)[#*: ]+$/, '$1' );
		return before + replacement + wikitext.slice( range.end );
	}

	/**
	 * Add an idletimestamp parameter to the matching unblock request.
	 *
	 * @param {string} wikitext - The wikitext of the page.
	 * @param {{index: number, count: number}} targetRequestPosition - The clicked request's position among open requests.
	 * @return {string} Updated wikitext.
	 */
	processWaitForUserResponse( wikitext, targetRequestPosition ) {
		const { start, end } = this.getPositionedOpenRequestRange( wikitext, targetRequestPosition );
		const template = wikitext.slice( start, end );
		const updatedTemplate = template.slice( 0, -2 ) +
			'|idletimestamp={{subst:CURRENTTIMESTAMP}}}}';
		return wikitext.slice( 0, start ) + updatedTemplate + wikitext.slice( end );
	}

	/**
	 * Replace a matching unblock request with an on-hold template.
	 *
	 * @param {string} wikitext - The page wikitext.
	 * @param {string} blockingAdmin - The blocking administrator.
	 * @param {boolean} hasUsernameParameter - Whether the request has a separate username parameter.
	 * @param {{index: number, count: number}} targetRequestPosition - The clicked request's position among open requests.
	 * @return {string} Updated wikitext.
	 */
	processWaitForBlockingAdmin( wikitext, blockingAdmin, hasUsernameParameter, targetRequestPosition ) {
		if ( hasUsernameParameter ) {
			throw new Error( 'Putting username requests on hold is not supported' );
		}
		if ( /[|{}[\]<>\r\n]/.test( blockingAdmin ) ) {
			throw new Error( 'Invalid blocking administrator name' );
		}
		const { start, end } = this.getPositionedOpenRequestRange( wikitext, targetRequestPosition );
		const template = wikitext.slice( start, end );
		const opening = template.match( /^\{\{\s*unblock\s*(?=\||\}\})/i );
		if ( !opening ) {
			throw new Error( 'Putting this unblock template on hold is not supported' );
		}
		const parts = this.getUnblockParameterParts( template.slice( opening[ 0 ].length, -2 ) );
		const reasonParts = parts.filter( ( part ) => part.key === '1' || part.key === 'reason' );
		if ( reasonParts.length > 1 || parts.some( ( part ) => part.key !== '1' && part.key !== 'reason' && part.key !== 'category'
		) ) {
			throw new Error( 'Cannot put this request on hold without losing parameters. Refusing to edit.' );
		}
		const reason = reasonParts.length ? reasonParts[ 0 ].value : '';
		const category = parts.filter( ( part ) => part.key === 'category' ).map( ( part ) => part.raw ).join( '' );
		const replacement = '{{Unblock on hold|1=' + blockingAdmin + '|2=' + reason + '|3=' + this.SIGNATURE + category + '}}';
		return wikitext.slice( 0, start ) + replacement + wikitext.slice( end );
	}

	getUnblockParameterParts( text ) {
		const parts = [];
		if ( !text ) {
			return parts;
		}
		if ( text[ 0 ] !== '|' ) {
			throw new Error( 'Unable to parse the unblock parameters' );
		}
		const stack = [];
		let start = 1;
		let equals = -1;
		let position = 1;
		for ( let i = 1; i <= text.length; i++ ) {
			if ( text.startsWith( '<!--', i ) ) {
				const end = text.indexOf( '-->', i + 4 );
				if ( end === -1 ) {
					throw new Error( 'Unable to parse the unblock reason' );
				}
				i = end + 2;
				continue;
			}
			const tag = text.slice( i ).match( /^<(nowiki|ref|pre|syntaxhighlight|source|math)\b[^>]*>/i );
			if ( tag ) {
				if ( /\/\s*>$/.test( tag[ 0 ] ) ) {
					i += tag[ 0 ].length - 1;
				} else {
					const closing = new RegExp( '</' + tag[ 1 ] + '\\s*>', 'i' ).exec( text.slice( i + tag[ 0 ].length ) );
					if ( !closing ) {
						throw new Error( 'Unable to parse the unblock reason' );
					}
					i += tag[ 0 ].length + closing.index + closing[ 0 ].length - 1;
				}
				continue;
			}
			const pair = text.slice( i, i + 2 );
			if ( pair === '{{' || pair === '[[' ) {
				stack.push( pair === '{{' ? '}}' : ']]' );
				i++;
			} else if ( pair === stack[ stack.length - 1 ] ) {
				stack.pop();
				i++;
			} else if ( pair === '}}' || pair === ']]' ) {
				throw new Error( 'Unable to parse the unblock reason' );
			} else if ( stack.length === 0 && text[ i ] === '=' && equals === -1 ) {
				equals = i;
			} else if ( stack.length === 0 && ( text[ i ] === '|' || i === text.length ) ) {
				const key = equals === -1 ? String( position++ ) : text.slice( start, equals ).trim();
				parts.push( {
					key: key,
					named: equals !== -1,
					value: text.slice( equals === -1 ? start : equals + 1, i ),
					raw: text.slice( start - 1, i )
				} );
				start = i + 1;
				equals = -1;
			}
		}
		if ( stack.length ) {
			throw new Error( 'Unable to parse the unblock reason' );
		}
		return parts;
	}

	/**
	 * Remove the idletimestamp parameter from the matching unblock request.
	 *
	 * @param {string} wikitext - The wikitext of the page.
	 * @param {{index: number, count: number}} targetRequestPosition - The clicked request's position among open requests.
	 * @return {string} Updated wikitext.
	 */
	processUnpause( wikitext, targetRequestPosition ) {
		const { start, end } = this.getPositionedOpenRequestRange( wikitext, targetRequestPosition );
		const template = wikitext.slice( start, end );
		const opening = template.match( /^\{\{\s*[^|}]+/ );
		const parts = this.getUnblockParameterParts( template.slice( opening[ 0 ].length, -2 ) );
		const updatedTemplate = opening[ 0 ] + parts.filter( ( part ) => part.key !== 'idletimestamp' || !/^\s*\d{14}\s*$/.test( part.value )
		).map( ( part ) => part.raw ).join( '' ) + '}}';
		if ( template === updatedTemplate ) {
			throw new Error( 'Unable to find an idletimestamp parameter in the unblock template' );
		}
		return wikitext.slice( 0, start ) + updatedTemplate + wikitext.slice( end );
	}

	/**
	 * Restore the original reason from a matching on-hold unblock request.
	 *
	 * @param {string} wikitext - The page wikitext.
	 * @param {{index: number, count: number}} targetRequestPosition - The clicked request's position among open requests.
	 * @return {string} Updated wikitext.
	 */
	processRemoveHold( wikitext, targetRequestPosition ) {
		const { start, end } = this.getPositionedOpenRequestRange( wikitext, targetRequestPosition );
		const template = wikitext.slice( start, end );
		const opening = template.match( /^\{\{\s*unblock[ _-]+on[ _-]+hold\s*(?=\||\}\})/i );
		if ( !opening ) {
			throw new Error( 'The clicked request is not an on-hold unblock request. Refusing to edit.' );
		}
		const parts = this.getUnblockParameterParts( template.slice( opening[ 0 ].length, -2 ) );
		const reasonParts = parts.filter( ( part ) => part.key === '2' || part.key === 'reason' );
		if ( reasonParts.length > 1 || parts.some( ( part ) => ![ '1', '2', '3', 'reason', 'category' ].includes( part.key )
		) ) {
			throw new Error( 'Cannot remove this hold without losing parameters. Refusing to edit.' );
		}
		const reason = reasonParts.length ? reasonParts[ 0 ].value : '';
		const category = parts.filter( ( part ) => part.key === 'category' ).map( ( part ) => part.raw ).join( '' );
		return wikitext.slice( 0, start ) + '{{Unblock|reason=' + reason + category + '}}' + wikitext.slice( end );
	}

	getPositionedOpenRequestRange( wikitext, targetRequestPosition ) {
		if ( !targetRequestPosition || !Number.isInteger( targetRequestPosition.index ) ||
			!Number.isInteger( targetRequestPosition.count ) || targetRequestPosition.index < 0 ||
			targetRequestPosition.count < 1 ) {
			throw new Error( 'Unable to identify the clicked open unblock request. Refusing to edit.' );
		}
		const requestRanges = this.getOpenUnblockRequestRanges( wikitext );
		if ( requestRanges.length !== targetRequestPosition.count ) {
			throw new Error(
				'Open unblock request count mismatch: HTML has ' + targetRequestPosition.count +
				' requests, but wikitext has ' + requestRanges.length + '. Refusing to edit.'
			);
		}
		const targetRange = requestRanges[ targetRequestPosition.index ];
		if ( !targetRange ) {
			throw new Error( 'The clicked open unblock request was not found in wikitext. Refusing to edit.' );
		}
		return targetRange;
	}

	getTemplateRangeAt( wikitext, start, nowikiRanges ) {
		let depth = 0;
		let closePos = -1;
		for ( let i = start; i < wikitext.length - 1; i++ ) {
			if ( this.isInsideNowiki( i, nowikiRanges ) ) {
				continue;
			}
			if ( wikitext.slice( i, i + 2 ) === '{{' ) {
				depth++;
				i++;
			} else if ( wikitext.slice( i, i + 2 ) === '}}' ) {
				depth--;
				if ( depth === 0 ) {
					closePos = i;
					break;
				}
				i++;
			}
		}
		if ( closePos === -1 ) {
			throw new Error( 'Failed to find the closing braces of the unblock template' );
		}
		return { start, closePos };
	}

	getOpenUnblockRequestRanges( wikitext ) {
		const excludedRanges = this.getUnparsedRanges( wikitext );
		const requestRanges = [];
		const openingPattern = /\{\{\s*(unblock(?:[\s_-]+[A-Za-z0-9_-]+)*)\s*(?=\||\}\})/gi;
		for ( const opening of wikitext.matchAll( openingPattern ) ) {
			if ( this.isInsideNowiki( opening.index, excludedRanges ) ) {
				continue;
			}
			const normalizedName = opening[ 1 ].replace( /[_-]+/g, ' ' ).replace( /\s+/g, ' ' ).toLowerCase();
			// {{Unblock link}} is a helper that builds an appeal URL (often used inside block notices), not a request.
			if ( normalizedName.split( ' ' ).includes( 'reviewed' ) || normalizedName === 'unblock link' ||
				normalizedName === 'unblock auto' || normalizedName.startsWith( 'unblock auto ' ) ) {
				continue;
			}
			const range = this.getTemplateRangeAt( wikitext, opening.index, excludedRanges );
			requestRanges.push( { start: opening.index, end: range.closePos + 2 } );
		}
		return requestRanges;
	}

	/**
	 * Find comments and literal-wikitext tags whose contents cannot contain requests.
	 */
	getUnparsedRanges( wikitext ) {
		const ranges = [];
		const openingPattern = /<!--|<(nowiki|ref|pre|syntaxhighlight|source|math)\b(?:"[^"]*"|'[^']*'|[^'">])*?>/gi;
		let opening;
		while ( ( opening = openingPattern.exec( wikitext ) ) ) {
			if ( opening[ 1 ] && /\/\s*>$/.test( opening[ 0 ] ) ) {
				continue;
			}
			let end;
			if ( !opening[ 1 ] ) {
				const closing = wikitext.indexOf( '-->', openingPattern.lastIndex );
				end = closing === -1 ? wikitext.length : closing + 3;
			} else {
				const closingPattern = new RegExp( '</' + opening[ 1 ] + '\\s*>', 'gi' );
				closingPattern.lastIndex = openingPattern.lastIndex;
				const closing = closingPattern.exec( wikitext );
				end = closing ? closing.index + closing[ 0 ].length : wikitext.length;
			}
			ranges.push( [ opening.index, end ] );
			openingPattern.lastIndex = end;
		}
		return ranges;
	}

	/**
	 * Prevent unbalanced template braces (for example, unescaped `}}`) in a reviewer response from closing its enclosing template.
	 */
	escapeUnbalancedTemplateBraces( text ) {
		const nowikiRanges = this.getNowikiRanges( text );
		const openingBraces = [];
		const unmatchedClosingBraces = new Set();
		let nowikiRangeIndex = 0;
		for ( let i = 0; i < text.length - 1; ) {
			while ( nowikiRangeIndex < nowikiRanges.length && nowikiRanges[ nowikiRangeIndex ][ 1 ] <= i ) {
				nowikiRangeIndex++;
			}
			const nowikiRange = nowikiRanges[ nowikiRangeIndex ];
			if ( nowikiRange && i >= nowikiRange[ 0 ] ) {
				i = nowikiRange[ 1 ];
			} else if ( text.slice( i, i + 2 ) === '{{' ) {
				openingBraces.push( i );
				i += 2;
			} else if ( text.slice( i, i + 2 ) === '}}' ) {
				if ( openingBraces.length ) {
					openingBraces.pop();
				} else {
					unmatchedClosingBraces.add( i );
				}
				i += 2;
			} else {
				i++;
			}
		}

		const unmatchedOpeningBraces = new Set( openingBraces );
		let escapedText = '';
		for ( let i = 0; i < text.length; ) {
			if ( unmatchedOpeningBraces.has( i ) ) {
				escapedText += '{<nowiki/>{';
				i += 2;
			} else if ( unmatchedClosingBraces.has( i ) ) {
				escapedText += '}<nowiki/>}';
				i += 2;
			} else {
				escapedText += text[ i ];
				i++;
			}
		}
		return escapedText;
	}

	/**
	 * Find non-self-closing nowiki elements, including unterminated ones.
	 *
	 * @param {string} wikitext - The wikitext to search.
	 * @return {Array<number[]>} Start-inclusive, end-exclusive UTF-16 offset pairs.
	 */
	getNowikiRanges( wikitext ) {
		// eslint-disable-next-line no-useless-concat
		const tagPattern = new RegExp( '<\\/?no' + 'wiki\\b(?:\\s+(?:"[^"]*"|\'[^\']*\'|[^\'"<>])*)?\\s*\\/?>', 'gi' );
		const ranges = [];
		let start;
		for ( const match of wikitext.matchAll( tagPattern ) ) {
			if ( match[ 0 ][ 1 ] === '/' ) {
				if ( start !== undefined ) {
					ranges.push( [ start, match.index + match[ 0 ].length ] );
					start = undefined;
				}
			} else if ( start === undefined && !/\/\s*>$/.test( match[ 0 ] ) ) {
				start = match.index;
			}
		}
		if ( start !== undefined ) {
			ranges.push( [ start, wikitext.length ] );
		}
		return ranges;
	}

	isInsideNowiki( position, ranges ) {
		return ranges.some( ( range ) => position >= range[ 0 ] && position < range[ 1 ] );
	}

	/**
	 * Is there a signature (four tildes) present in the given text, outside of a nowiki element?
	 */
	hasSignature( text ) {
		// no literal signature?
		if ( !text.includes( this.SIGNATURE ) ) {
			return false;
		}

		// if there's a literal signature and no nowiki elements,
		// there must be a real signature
		// eslint-disable-next-line no-useless-concat
		if ( !text.includes( '<no' + 'wiki>' ) ) {
			return true;
		}

		// Save all nowiki spans
		const nowikiSpanStarts = []; // list of ignored span beginnings
		const nowikiSpanLengths = []; // list of ignored span lengths
		// eslint-disable-next-line no-useless-concat
		const NOWIKI_RE = new RegExp( '<no' + 'wiki>.*?</no' + 'wiki>', 'g' );
		let spanMatch;
		do {
			spanMatch = NOWIKI_RE.exec( text );
			if ( spanMatch ) {
				nowikiSpanStarts.push( spanMatch.index );
				nowikiSpanLengths.push( spanMatch[ 0 ].length );
			}
		} while ( spanMatch );

		// So that we don't check every ignore span every time
		let nowikiSpanStartIdx = 0;

		const SIG_RE = new RegExp( this.SIGNATURE, 'g' );
		let sigMatch;

		matchLoop:
		do {
			sigMatch = SIG_RE.exec( text );
			if ( sigMatch ) {
				// Check that we're not inside a nowiki
				for ( let nwIdx = nowikiSpanStartIdx; nwIdx <
					nowikiSpanStarts.length; nwIdx++ ) {
					if ( sigMatch.index > nowikiSpanStarts[ nwIdx ] ) {
						if ( sigMatch.index + sigMatch[ 0 ].length <=
							nowikiSpanStarts[ nwIdx ] + nowikiSpanLengths[ nwIdx ] ) {

							// Invalid sig
							continue matchLoop;
						} else {
							// We'll never encounter this span again, since
							// headers only get later and later in the wikitext
							nowikiSpanStartIdx = nwIdx;
						}
					}
				}

				// We aren't inside a nowiki
				return true;
			}
		} while ( sigMatch );
		return false;
	}
}

'use client'
import type { ReactElement } from 'react'

import styles from './HideLanguageMenu.module.css'

/** Hides Payload's content language menu while it is on the page. */
export const HideLanguageMenu = (): ReactElement => <span className={styles.marker} hidden />

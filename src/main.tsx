import React from 'react';
import {createRoot} from 'react-dom/client';
import {MantineProvider} from '@mantine/core';
import '@mantine/core/styles.css';
import { MockAccess } from './MockAccess';
import {theme} from './theme';
import './style.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><MantineProvider theme={theme} forceColorScheme="light"><MockAccess/></MantineProvider></React.StrictMode>);

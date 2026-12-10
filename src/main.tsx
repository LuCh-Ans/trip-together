import React from 'react';
import {createRoot} from 'react-dom/client';
import {MantineProvider} from '@mantine/core';
import '@mantine/core/styles.css';
import { Access } from './CloudAccess';
import {theme} from './theme';
import './style.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><MantineProvider theme={theme} forceColorScheme="light"><Access/></MantineProvider></React.StrictMode>);

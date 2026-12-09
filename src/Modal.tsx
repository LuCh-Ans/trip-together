import type {ReactNode} from 'react';
import {Modal as MantineModal} from '@mantine/core';
export function Modal({title,onClose,children,locked=false,active=true,confirmation=false,suspended=false}:{title:string;onClose:()=>void;children:ReactNode;locked?:boolean;active?:boolean;confirmation?:boolean;suspended?:boolean}){
 return <MantineModal opened={active} onClose={()=>{if(!locked&&!suspended)onClose()}} title={title} centered size={620} padding={24} radius={24} keepMounted
  zIndex={confirmation?2200:2000} trapFocus={!suspended} closeOnEscape={!locked&&!suspended} closeOnClickOutside={!locked&&!suspended}
  closeButtonProps={{'aria-label':'Закрыть',disabled:locked||suspended}} overlayProps={{backgroundOpacity:0.35}} transitionProps={{duration:0}}
  styles={{title:{fontSize:26,fontWeight:700,lineHeight:1.2,overflowWrap:'anywhere'},content:{maxHeight:'88dvh'},header:{alignItems:'flex-start'},body:{overflowWrap:'anywhere'}}}>{children}</MantineModal>;
}

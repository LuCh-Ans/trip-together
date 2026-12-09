import { createTheme, Button, TextInput, Textarea, ActionIcon, CloseButton, Paper } from '@mantine/core';
export const theme = createTheme({
 primaryColor:'trip',primaryShade:6,
 colors:{trip:['#F5F5F5','#E6E6E6','#CCCCCC','#AAAAAA','#777777','#444444','#111111','#222222','#080808','#000000']},
 fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
 headings:{fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',fontWeight:'700'},
 defaultRadius:'md',radius:{xs:'4px',sm:'8px',md:'12px',lg:'16px',xl:'24px'},
 spacing:{xs:'8px',sm:'12px',md:'16px',lg:'24px',xl:'32px'},
 components:{
  Button:Button.extend({defaultProps:{radius:999,size:'md',variant:'default'},styles:{root:{fontWeight:600,minHeight:44},label:{whiteSpace:'normal'}}}),
  TextInput:TextInput.extend({defaultProps:{size:'md',radius:'md'}}),
  Textarea:Textarea.extend({defaultProps:{size:'md',radius:'md'}}),
  ActionIcon:ActionIcon.extend({defaultProps:{size:40,radius:999,variant:'default'}}),
  CloseButton:CloseButton.extend({defaultProps:{size:40,radius:999}}),
  Paper:Paper.extend({defaultProps:{radius:'lg'}}),
 }
});

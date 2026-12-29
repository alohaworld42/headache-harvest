package de.schmerzverlauf.android;

/** Request-code lifecycle only: never holds a URI, payload, passphrase or health data.
 * Retired results cannot attach to a later operation. Exhaustion fails closed, no wrap/reuse. */
final class PickerGate {
    static final int NONE=-1, FIRST=4096, LAST=32766;
    private int next, current=NONE;
    PickerGate(int savedNext) { next=savedNext>=FIRST&&savedNext<=LAST+1?savedNext:LAST+1; }
    int nextCode(){return next;}
    boolean busy(){return current!=NONE;}
    int reserve(){
        if(busy()||next>LAST)return NONE;
        current=next++;return current;
    }
    boolean retire(int requestCode){
        if(current==NONE||requestCode!=current)return false;
        current=NONE;return true;
    }
}

package com.buffalo.billing.service;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Part names offered in the "Add part" drop-down, and the code each one gets.
 * A part's number is its prefix plus the next free sequence number, e.g. Service kit → SK-001, SK-002 …
 * Names that are not in the list get a prefix made from their initials (e.g. "Gear lever knob" → GLK).
 */
public final class PartCodes {

    private PartCodes() {}

    /** name → prefix, in the order shown in the drop-down. */
    public static final Map<String, String> CATALOGUE = new LinkedHashMap<>();
    static {
        // service & filters
        add("Service kit", "SK");
        add("Oil filter", "OF");
        add("Air filter", "AF");
        add("Fuel filter", "FF");
        add("Cabin filter", "CF");
        add("Engine oil", "EO");
        add("Gearbox oil", "GO");
        add("Coolant", "CL");
        add("Brake fluid", "BF");
        add("Spark plugs", "SP");
        add("Glow plugs", "GP");
        // belts & engine
        add("Timing belt kit", "TBK");
        add("Fan belt", "FB");
        add("Water pump", "WP");
        add("Thermostat", "TS");
        add("Radiator", "RAD");
        add("Radiator hose", "RH");
        add("Gasket", "GSK");
        // brakes
        add("Brake pads", "BP");
        add("Brake disc", "BD");
        add("Brake shoes", "BS");
        add("Brake drum", "BDR");
        // suspension & steering
        add("Shock absorber", "SA");
        add("Coil spring", "CS");
        add("Control arm", "CA");
        add("Ball joint", "BJ");
        add("Tie rod end", "TRE");
        add("Stabiliser link", "SL");
        add("Wheel bearing", "WB");
        add("CV joint", "CVJ");
        add("Engine mount", "EM");
        // clutch & drivetrain
        add("Clutch kit", "CK");
        add("Flywheel", "FW");
        // electrical
        add("Battery", "BAT");
        add("Alternator", "ALT");
        add("Starter motor", "STM");
        add("Headlight bulb", "HLB");
        add("Fuse", "FUS");
        add("Sensor", "SEN");
        // body & other
        add("Wiper blades", "WIP");
        add("Tyre", "TYR");
        add("Mirror", "MIR");
    }

    private static void add(String name, String prefix) {
        CATALOGUE.put(name, prefix);
    }

    /** The code prefix for a part name. */
    public static String prefixFor(String name) {
        String clean = name == null ? "" : name.trim();
        for (var e : CATALOGUE.entrySet()) {
            if (e.getKey().equalsIgnoreCase(clean)) return e.getValue();
        }
        // not in the catalogue: initials of the words (letters/digits only), or the first 3 letters of a single word
        String[] words = clean.replaceAll("[^A-Za-z0-9 ]", " ").trim().split("\\s+");
        StringBuilder sb = new StringBuilder();
        if (words.length == 1) {
            sb.append(words[0], 0, Math.min(3, words[0].length()));
        } else {
            for (String w : words) if (!w.isEmpty() && sb.length() < 4) sb.append(w.charAt(0));
        }
        String prefix = sb.toString().toUpperCase(Locale.ROOT);
        return prefix.isEmpty() ? "PRT" : prefix;
    }

    /**
     * Next free code for a prefix, given every part number already used – including deleted parts,
     * which keep their number with " (deleted …)" after it, so a code is never handed out twice.
     */
    public static String next(String prefix, Collection<String> usedNumbers) {
        Pattern p = Pattern.compile("^" + Pattern.quote(prefix) + "-(\\d+)(\\s.*)?$", Pattern.CASE_INSENSITIVE);
        int max = 0;
        for (String used : usedNumbers) {
            Matcher m = p.matcher(used.trim());
            if (m.matches()) {
                try {
                    max = Math.max(max, Integer.parseInt(m.group(1)));
                } catch (NumberFormatException ignored) {
                    // absurdly long number – skip it
                }
            }
        }
        return String.format("%s-%03d", prefix, max + 1);
    }
}
